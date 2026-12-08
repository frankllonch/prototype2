<?php
/**
 * What WordPress offers by default and this site has no use for, closed: each is a
 * door somebody tries on every WordPress site, whether or not anything is behind it.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/* ---------------------------------------------------------------- XML-RPC */

// The old remote interface: the block editor and the forms use the REST API, and what is left
// of this one is password guessing in bulk and pingbacks used to relay attacks.
add_filter( 'xmlrpc_enabled', '__return_false' );
add_filter( 'xmlrpc_methods', '__return_empty_array' );
add_filter( 'wp_headers', function ( $headers ) {
	unset( $headers['X-Pingback'] );
	return $headers;
} );

/* ---------------------------------------------------- who has an account */

/**
 * The list of users is for people who are signed in: asked by anyone else, it is the list of
 * names to try at the login page.
 */
add_filter( 'rest_pre_dispatch', function ( $result, $server, $request ) {
	if ( null === $result && ! is_user_logged_in() && preg_match( '#^/wp/v2/users(?:/|$)#', (string) $request->get_route() ) ) {
		return new WP_Error( 'rest_forbidden', __( 'Sorry, you are not allowed to do that.' ), [ 'status' => 401 ] );
	}
	return $result;
}, 10, 3 );

// Nor are the users listed in the sitemap.
add_filter( 'wp_sitemaps_add_provider', fn( $provider, string $name ) => 'users' === $name ? false : $provider, 10, 2 );

/* ------------------------------------------- pages the site does not have */

/**
 * An author's page (which is also how `?author=1` gives a login name away), a month's, a
 * category's or a tag's, a search, a blog post, a second page of the front page: the site has none of these, and each would otherwise answer with a copy of
 * Artwork under an address of its own.
 */
function cvc_not_a_page(): bool {
	return is_author() || is_date() || is_category() || is_tag() || is_search()
		|| is_singular( 'post' ) || ( is_home() && is_paged() );
}

// On `wp`, once the request is understood and before any template is chosen, so that what
// follows — the canonical redirect, the kept pages, the theme — all see a 404.
add_action( 'wp', function () {
	if ( is_admin() || is_feed() || is_robots() || is_favicon() || ! cvc_not_a_page() ) {
		return;
	}
	global $wp_query;
	$wp_query->set_404();
	status_header( 404 );
	nocache_headers();
} );

// `?author=1` is answered before that with a redirect to the author's address, name included.
add_filter( 'redirect_canonical', function ( $redirect, $requested ) {
	return is_string( $requested ) && preg_match( '/[?&]author=/', $requested ) ? false : $redirect;
}, 10, 2 );

/* ---------------------------------------------------------------- headers */

/**
 * What every answer says to the browser about how it may be used: a file is what its type says
 * it is, the site is not shown inside another site's frame, and a link out carries the site's
 * name but not the page's address. The same lines go into the web server's rules for the pages
 * it hands out by itself (cvc_speed_rules).
 */
function cvc_security_headers(): array {
	return [
		'X-Content-Type-Options' => 'nosniff',
		'X-Frame-Options'        => 'SAMEORIGIN',
		'Referrer-Policy'        => 'strict-origin-when-cross-origin',
	];
}

// Not while Fast pages is on: its rules already put them on every answer the server gives, the
// pages built here included, and on a host that runs PHP as a separate process the server adds
// its own beside these instead of replacing them, so each would be sent twice.
add_action( 'send_headers', function () {
	if ( cvc_speed_on() ) {
		return;
	}
	foreach ( cvc_security_headers() as $name => $value ) {
		header( "$name: $value", true );
	}
} );
