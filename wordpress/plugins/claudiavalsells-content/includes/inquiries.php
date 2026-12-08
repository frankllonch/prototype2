<?php
/** The order desk. */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action( 'rest_api_init', function () {
	register_rest_route( 'cv/v1', '/inquiries', [
		'methods'             => 'POST',
		'callback'            => 'cvc_inquiry',
		'permission_callback' => '__return_true',
	] );
} );

/**
 * Mail leaves from info@ at the site's own domain, as the old site's forms did, instead of
 * WordPress's wordpress@. Only WordPress's default is replaced, so a sender set by a mail plugin
 * (WP Mail SMTP) still wins.
 */
function cvc_mail_domain(): string {
	$host = strtolower( (string) wp_parse_url( home_url(), PHP_URL_HOST ) );
	return preg_replace( '/^www\./', '', $host ) ?? $host;
}

add_filter( 'wp_mail_from', function ( $from ) {
	$from = (string) $from;
	if ( '' !== $from && ! str_starts_with( strtolower( $from ), 'wordpress@' ) ) {
		return $from;
	}
	$domain = cvc_mail_domain();
	return str_contains( $domain, '.' ) ? 'info@' . $domain : $from;
} );

add_filter( 'wp_mail_from_name', function ( $name ) {
	return ( '' === (string) $name || 'WordPress' === $name ) ? get_bloginfo( 'name' ) : $name;
} );

/** Where the form posts. The theme prints it as the form's action. */
function cvc_inquiries_endpoint(): string {
	return rest_url( 'cv/v1/inquiries' );
}

/**
 * Anything bound for a mail header loses its control characters, which is how a
 * second recipient gets added.
 */
function cvc_header_safe( string $value, int $max ): string {
	$value = preg_replace( '/[\x00-\x1F\x7F]+/u', ' ', $value ) ?? '';
	return mb_substr( trim( preg_replace( '/\s+/u', ' ', $value ) ), 0, $max );
}

function cvc_body_safe( string $value, int $max ): string {
	$value = str_replace( "\r\n", "\n", $value );
	$value = preg_replace( '/[^\P{C}\n\t]+/u', '', $value ) ?? '';
	return mb_substr( trim( $value ), 0, $max );
}

/**
 * The sender's address, hashed with a pepper before it becomes a key, so the
 * store never holds a list of who has written.
 */
function cvc_sender_key(): string {
	$pepper = get_option( 'cv_inquiry_pepper' );
	if ( ! $pepper ) {
		$pepper = wp_generate_password( 48, true, true );
		update_option( 'cv_inquiry_pepper', $pepper, false );
	}
	$ip = $_SERVER['REMOTE_ADDR'] ?? '';
	return substr( hash_hmac( 'sha256', $ip, $pepper ), 0, 24 );
}

/** Counts a window up and says whether it is over. */
function cvc_over( string $name, int $limit, int $seconds ): bool {
	$count = (int) get_transient( $name );
	if ( $count >= $limit ) {
		return true;
	}
	set_transient( $name, $count + 1, $seconds );
	return false;
}

function cvc_inquiry( WP_REST_Request $request ) {
	$p = fn( string $key ) => (string) ( $request->get_param( $key ) ?? '' );

	// The two forms: the Color Chart's orders, and the gallery's inquiries on Artwork.
	$gallery = 'gallery' === $p( 'desk' );
	$to      = cvc_option( 'cv_inquiry_to' );
	$other   = $gallery ? cvc_option( 'cv_inquiry_to_gallery' ) : '';
	if ( $other && is_email( $other ) ) {
		$to = $other;
	}
	if ( ! $to || ! is_email( $to ) ) {
		return new WP_REST_Response( [ 'error' => 'unconfigured' ], 503 );
	}

	// The two silent traps: a field no person can see, and a form submitted in less time than a
	// message takes to type, or left open past any reason. The field is `leave_blank`; `website`
	// was its name before, which a browser's autofill could fill in for a real person.
	if ( '' !== trim( $p( 'website' ) ) || '' !== trim( $p( 'leave_blank' ) ) ) {
		return new WP_REST_Response( [ 'ok' => true ], 200 );
	}
	// How long the form was open, as the visitor's browser counted it. Not the time on their clock
	// set against the time on this server's: a clock a minute fast would make a message typed in
	// that minute look sent before it was started, and it would be dropped without a word. A page
	// still running an older script sends only `started`, read as before.
	$elapsed = $request->get_param( 'elapsed' );
	if ( is_numeric( $elapsed ) ) {
		$age = (float) $elapsed;
	} else {
		$started = (float) $p( 'started' );
		$age     = $started > 0 ? ( microtime( true ) * 1000 ) - $started : -1;
	}
	if ( $age < 3000 || $age > 12 * HOUR_IN_SECONDS * 1000 ) {
		return new WP_REST_Response( [ 'ok' => true ], 200 );
	}

	$name    = cvc_header_safe( $p( 'name' ), 120 );
	$country = cvc_header_safe( $p( 'country' ), 80 );
	$email   = cvc_header_safe( $p( 'email' ), 160 );
	$subject = cvc_header_safe( $p( 'subject' ), 160 );
	$message = cvc_body_safe( $p( 'message' ), 4000 );

	if ( mb_strlen( $name ) < 2 || mb_strlen( $message ) < 10 ) {
		return new WP_REST_Response( [ 'error' => 'invalid' ], 400 );
	}
	if ( ! is_email( $email ) ) {
		return new WP_REST_Response( [ 'error' => 'email' ], 400 );
	}

	$key = cvc_sender_key();
	if ( cvc_over( "cv_inq_h_$key", 3, HOUR_IN_SECONDS ) || cvc_over( "cv_inq_d_$key", 6, DAY_IN_SECONDS ) ) {
		return new WP_REST_Response( [ 'error' => 'rate' ], 429 );
	}
	if ( cvc_over( 'cv_inq_all_' . gmdate( 'Ymd' ), max( 1, (int) cvc_option( 'cv_inquiry_cap' ) ), DAY_IN_SECONDS ) ) {
		return new WP_REST_Response( [ 'error' => 'rate' ], 429 );
	}

	$lines = [
		sprintf( '%s: %s', 'Name', $name ),
		sprintf( '%s: %s', 'Email', $email ),
	];
	if ( $country ) {
		$lines[] = sprintf( '%s: %s', 'Country', $country );
	}
	if ( $subject ) {
		$lines[] = sprintf( '%s: %s', 'Subject', $subject );
	}
	$form = $gallery ? 'the Gallery inquiries form' : 'the Colour Chart order form';
	$body = implode( "\n", $lines ) . "\n\n" . $message . "\n\n—\n" . sprintf( 'Sent from %s on %s.', $form, home_url( '/' ) );

	// The address alone: wp_mail splits a Reply-To on commas, so a name with one in it would read
	// as a second address.
	$headers = [
		'Content-Type: text/plain; charset=UTF-8',
		'Reply-To: ' . $email,
	];
	$sent = wp_mail( $to, sprintf( '%s — %s', $gallery ? 'Gallery inquiry' : 'Colour chart inquiry', $subject ?: $name ), $body, $headers );

	if ( ! $sent ) {
		return new WP_REST_Response( [ 'error' => 'server' ], 500 );
	}
	return new WP_REST_Response( [ 'ok' => true ], 200 );
}
