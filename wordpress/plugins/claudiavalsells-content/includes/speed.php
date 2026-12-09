<?php
/**
 * Fast pages: each public page is kept as a file the web server hands out by
 * itself, and browsers are told to keep pictures, fonts, styles and scripts.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const CVC_SPEED_MARK = 'Claudia Valsells speed';
/** The addresses kept: lower-case folders ending in a slash, nothing else. */
const CVC_SPEED_PATH = '(?:[a-z0-9_-]+/)*';

function cvc_speed_on(): bool {
	return (bool) get_option( 'cvc_speed_on' );
}

function cvc_speed_dir(): string {
	return WP_CONTENT_DIR . '/cache/cv-pages';
}

function cvc_speed_probe_dir(): string {
	return WP_CONTENT_DIR . '/cache/cv-probe';
}

function cvc_speed_url_path( string $inside ): string {
	return (string) wp_parse_url( content_url( $inside ), PHP_URL_PATH );
}

/** The site's own folder in its address: `/`, or `/nova/` on a copy kept in one. */
function cvc_speed_base(): string {
	return trailingslashit( (string) ( wp_parse_url( home_url( '/' ), PHP_URL_PATH ) ?: '/' ) );
}

/**
 * The rules for the web server, for the folder they are written into: `$files`
 * is where the kept pages are on disk and `$url` the same folder by address.
 * Only directives a server that already runs WordPress's own rules accepts.
 */
function cvc_speed_rules( string $files, string $url ): string {
	$year  = 'public, max-age=31536000';
	$month = 'public, max-age=2592000';
	$safe = [];
	foreach ( cvc_security_headers() as $name => $value ) {
		$safe[] = 'Header set ' . $name . ' "' . $value . '"';
	}
	return implode( "\n", [
		'# BEGIN ' . CVC_SPEED_MARK,
		'<IfModule mod_rewrite.c>',
		'RewriteEngine On',
		// Styles and scripts whose address carries their version never change under that address.
		'RewriteCond %{QUERY_STRING} (^|&)v(er)?=',
		'RewriteRule \.(?:css|js)$ - [E=CV_STAMPED:1]',
		'RewriteCond %{REQUEST_METHOD} =GET',
		'RewriteCond %{QUERY_STRING} ^$',
		'RewriteCond %{HTTP_COOKIE} !(wp-postpass_|comment_author_) [NC]',
		'RewriteCond "' . $files . '/$1index.html" -f',
		'RewriteRule ^(' . CVC_SPEED_PATH . ')$ ' . $url . '/$1index.html [L]',
		'</IfModule>',
		'<IfModule mod_headers.c>',
		// The same lines WordPress sends with the pages it builds (includes/hardening.php), for
		// the pages and files the server hands out by itself.
		...$safe,
		'Header set Cache-Control "' . $year . ', immutable" env=CV_STAMPED',
		'<FilesMatch "\.(?:woff2?|ttf|otf)$">',
		'Header set Cache-Control "' . $year . '"',
		'</FilesMatch>',
		'<FilesMatch "\.(?:jpe?g|png|gif|webp|avif|svg|ico|mp4|webm)$">',
		'Header set Cache-Control "' . $month . '"',
		'</FilesMatch>',
		'</IfModule>',
		'# END ' . CVC_SPEED_MARK,
	] ) . "\n";
}

/**
 * What the kept pages' own folder says: they are UTF-8, a browser asks before
 * reusing one (by date alone: the server's ETag stops matching once it compresses
 * the page), and off the live site they stay unlisted.
 */
function cvc_speed_page_rules(): string {
	return "AddDefaultCharset UTF-8\nFileETag None\n<IfModule mod_headers.c>\nHeader set Cache-Control \"no-cache\"\n"
		. ( cvc_is_production() ? '' : "Header set X-Robots-Tag \"noindex, nofollow\"\n" )
		. "</IfModule>\n";
}

function cvc_speed_root_rules(): string {
	return cvc_speed_rules( cvc_speed_dir(), untrailingslashit( cvc_speed_url_path( 'cache/cv-pages' ) ) );
}

function cvc_speed_htaccess(): string {
	if ( ! function_exists( 'get_home_path' ) ) {
		require_once ABSPATH . 'wp-admin/includes/file.php';
	}
	return get_home_path() . '.htaccess';
}

function cvc_speed_put( string $file, string $content ): bool {
	if ( ! wp_mkdir_p( dirname( $file ) ) ) {
		return false;
	}
	$tmp = $file . '.' . wp_generate_password( 8, false ) . '.tmp';
	if ( false === @file_put_contents( $tmp, $content ) ) {
		return false;
	}
	if ( ! @rename( $tmp, $file ) ) {
		@unlink( $tmp );
		return false;
	}
	return true;
}

/**
 * A copy of the rules in a folder of their own, with one page to hand out: the
 * admin's browser asks for it before the rules go into the site's own file,
 * where a rule the server refuses would take the whole site down.
 */
function cvc_speed_probe(): string {
	$dir = cvc_speed_probe_dir();
	$url = untrailingslashit( cvc_speed_url_path( 'cache/cv-probe' ) );
	$ok  = cvc_speed_put( "$dir/pages/index.html", 'cv-speed-ok' )
		&& cvc_speed_put( "$dir/pages/.htaccess", cvc_speed_page_rules() )
		&& cvc_speed_put( "$dir/.htaccess", cvc_speed_rules( "$dir/pages", "$url/pages" ) );
	return $ok ? content_url( 'cache/cv-probe/' ) : '';
}

/** The rules into the site's .htaccess, above WordPress's own, or out of it. */
function cvc_speed_write_rules( bool $on ): bool {
	$file = cvc_speed_htaccess();
	$now  = is_file( $file ) ? @file_get_contents( $file ) : '';
	if ( false === $now || ( is_file( $file ) ? ! wp_is_writable( $file ) : ! wp_is_writable( dirname( $file ) ) ) ) {
		return false;
	}
	$mark = preg_quote( CVC_SPEED_MARK, '/' );
	$rest = (string) preg_replace( "/^# BEGIN $mark\\n.*?^# END $mark\\n+/ms", '', $now );
	$new  = $on ? cvc_speed_root_rules() . "\n" . $rest : $rest;
	if ( $new === $now ) {
		return true;
	}
	// The file as it was before these rules first went in, beside it.
	if ( $rest === $now && '' !== $now && ! is_file( $file . '.cv-backup' ) ) {
		@copy( $file, $file . '.cv-backup' );
	}
	return cvc_speed_put( $file, $new );
}

function cvc_speed_rules_written(): bool {
	$now = (string) @file_get_contents( cvc_speed_htaccess() );
	return str_contains( $now, cvc_speed_root_rules() );
}

function cvc_speed_turn( bool $on ): bool {
	if ( $on && ! ( cvc_speed_put( cvc_speed_dir() . '/.htaccess', cvc_speed_page_rules() ) && cvc_speed_write_rules( true ) ) ) {
		return false;
	}
	if ( ! $on ) {
		cvc_speed_write_rules( false );
		cvc_speed_remove( cvc_speed_dir(), true );
		wp_clear_scheduled_hook( 'cvc_speed_warm' );
		foreach ( [ 'cvc_speed_queue', 'cvc_speed_tried', 'cvc_speed_note', 'cvc_speed_round' ] as $option ) {
			delete_option( $option );
		}
	}
	cvc_speed_remove( cvc_speed_probe_dir(), true );
	update_option( 'cvc_speed_on', $on ? 1 : 0, true );
	update_option( 'cvc_speed_sig', cvc_speed_signature(), false );
	if ( $on ) {
		cvc_speed_empty();
	}
	return true;
}

function cvc_speed_remove( string $dir, bool $itself = false ): void {
	if ( ! is_dir( $dir ) || ! str_starts_with( $dir, WP_CONTENT_DIR . '/cache/cv-' ) ) {
		return;
	}
	$items = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $dir, FilesystemIterator::SKIP_DOTS ), RecursiveIteratorIterator::CHILD_FIRST );
	foreach ( $items as $item ) {
		if ( $item->isDir() ) {
			@rmdir( $item->getPathname() );
		} elseif ( $itself || '.htaccess' !== $item->getFilename() ) {
			@unlink( $item->getPathname() );
		}
	}
	if ( $itself ) {
		@rmdir( $dir );
	}
}

function cvc_speed_count(): int {
	if ( ! is_dir( cvc_speed_dir() ) ) {
		return 0;
	}
	$n = 0;
	foreach ( new RecursiveIteratorIterator( new RecursiveDirectoryIterator( cvc_speed_dir(), FilesystemIterator::SKIP_DOTS ) ) as $item ) {
		$n += 'index.html' === $item->getFilename() ? 1 : 0;
	}
	return $n;
}

/* ------------------------------------------------------------ keeping a page */

/** The file a request's page is kept in, or '' for a request that is not kept. */
function cvc_speed_file_for( string $uri ): string {
	$base = cvc_speed_base();
	if ( ! str_starts_with( $uri, $base ) || ! preg_match( '#^' . CVC_SPEED_PATH . '$#', substr( $uri, strlen( $base ) ) ) ) {
		return '';
	}
	return cvc_speed_dir() . '/' . substr( $uri, strlen( $base ) ) . 'index.html';
}

/** The scheme the site's address is written with (https or http), not the one of this request. */
function cvc_speed_scheme(): string {
	return 'https' === wp_parse_url( (string) get_option( 'home' ), PHP_URL_SCHEME ) ? 'https' : 'http';
}

/** Whether this request came the way the site's address is written. */
function cvc_speed_scheme_ok(): bool {
	return ( is_ssl() ? 'https' : 'http' ) === cvc_speed_scheme();
}

/**
 * Which emptying the kept pages belong to: a page built from what was there before one must
 * not be kept after it. `$fresh` reads the database rather than this request's memory.
 */
function cvc_speed_round( bool $fresh = false ): string {
	if ( $fresh ) {
		global $wpdb;
		return (string) $wpdb->get_var( $wpdb->prepare( "SELECT option_value FROM $wpdb->options WHERE option_name = %s", 'cvc_speed_round' ) );
	}
	return (string) get_option( 'cvc_speed_round', '' );
}

// Before anything else on template_redirect, the theme's quote-mark pass included: the buffer
// opened first is the last to see the page, so what is kept is the page as it is sent.
add_action( 'template_redirect', function () {
	if ( ! cvc_speed_on() || 'GET' !== ( $_SERVER['REQUEST_METHOD'] ?? '' ) || ! empty( $_GET ) || is_user_logged_in()
		|| is_404() || is_search() || is_feed() || is_preview() || is_trackback() || is_robots() || is_favicon() || is_embed()
		|| ( is_singular() && post_password_required() ) || ( defined( 'DONOTCACHEPAGE' ) && DONOTCACHEPAGE ) ) {
		return;
	}
	// One copy serves every visitor, so only a page asked for the way the site's address is
	// written is kept: one built over http links its styles over http, which an https page blocks.
	if ( ! cvc_speed_scheme_ok() ) {
		return;
	}
	$file = cvc_speed_file_for( (string) ( $_SERVER['REQUEST_URI'] ?? '' ) );
	if ( '' === $file ) {
		return;
	}
	$round = cvc_speed_round();
	ob_start( function ( string $html ) use ( $file, $round ) {
		if ( 200 === http_response_code() && str_contains( $html, '</html>' ) && cvc_speed_round( true ) === $round ) {
			cvc_speed_put( $file, $html );
		}
		return $html;
	} );
}, PHP_INT_MIN );

/* ------------------------------------------------------------ forgetting them */

/** Every kept page goes once this request is over: any change may show on any page. */
function cvc_speed_purge(): void {
	static $queued = false;
	if ( $queued || ! cvc_speed_on() ) {
		return;
	}
	$queued = true;
	add_action( 'shutdown', 'cvc_speed_empty' );
}

function cvc_speed_empty(): void {
	// The round first: a page still being built from the old content is then refused.
	update_option( 'cvc_speed_round', sprintf( '%.4F', microtime( true ) ), true );
	cvc_speed_remove( cvc_speed_dir() );
	if ( cvc_speed_on() && ! wp_next_scheduled( 'cvc_speed_warm' ) ) {
		wp_schedule_single_event( time() + 20, 'cvc_speed_warm' );
	}
}

/** Whether a change to this entry can show on a public page: it is published, or it is a picture. */
function cvc_speed_shows( $post ): bool {
	$post = get_post( $post );
	return $post instanceof WP_Post && ( 'publish' === $post->post_status || 'attachment' === $post->post_type );
}

// A draft being written, an autosave, a revision or a forgotten draft WordPress clears away
// changes no public page, and would empty them again and again.
add_action( 'transition_post_status', function ( $new, $old ) {
	if ( 'publish' === $new || 'publish' === $old ) {
		cvc_speed_purge();
	}
}, 10, 2 );
add_action( 'deleted_post', function ( $id, $post = null ) {
	if ( $post instanceof WP_Post && cvc_speed_shows( $post ) ) {
		cvc_speed_purge();
	}
}, 10, 2 );
foreach ( [ 'edit_attachment', 'delete_attachment', 'edited_term', 'delete_term', 'switch_theme', 'upgrader_process_complete', 'activated_plugin', 'deactivated_plugin', 'wp_update_nav_menu', 'customize_save_after' ] as $cvc_hook ) {
	add_action( $cvc_hook, 'cvc_speed_purge', 10, 0 );
}
unset( $cvc_hook );
add_action( 'set_object_terms', function ( $post_id ) {
	if ( cvc_speed_shows( $post_id ) ) {
		cvc_speed_purge();
	}
} );
foreach ( [ 'added_post_meta', 'updated_post_meta', 'deleted_post_meta' ] as $cvc_hook ) {
	add_action( $cvc_hook, function ( $meta_id, $post_id, $key ) {
		if ( ! in_array( $key, [ '_edit_lock', '_edit_last' ], true ) && cvc_speed_shows( $post_id ) ) {
			cvc_speed_purge();
		}
	}, 10, 3 );
}
unset( $cvc_hook );
foreach ( [ 'added_option', 'updated_option', 'deleted_option' ] as $cvc_hook ) {
	add_action( $cvc_hook, function ( $name ) {
		$name = (string) $name;
		if ( ( str_starts_with( $name, 'cv_' ) && ! in_array( $name, [ 'cv_imported_at', 'cv_inquiry_pepper' ], true ) )
			|| in_array( $name, [ 'blogname', 'blogdescription', 'permalink_structure', 'site_icon', 'blog_public', 'page_on_front', 'show_on_front' ], true ) ) {
			cvc_speed_purge();
		}
	} );
}
unset( $cvc_hook );

/** What the kept pages were built from: a new theme build or plugin version makes them stale. */
function cvc_speed_signature(): string {
	$theme = get_stylesheet_directory();
	return md5( implode( '|', [
		CVC_VERSION,
		wp_get_theme()->get( 'Version' ),
		(string) @file_get_contents( "$theme/assets/version.txt" ),
		(string) @filemtime( "$theme/wp.css" ),
		wp_get_environment_type(),
		home_url(),
	] ) );
}

add_action( 'admin_init', function () {
	if ( cvc_speed_on() && ! wp_doing_ajax() && get_option( 'cvc_speed_sig' ) !== cvc_speed_signature() ) {
		update_option( 'cvc_speed_sig', cvc_speed_signature(), false );
		cvc_speed_put( cvc_speed_dir() . '/.htaccess', cvc_speed_page_rules() );
		cvc_speed_purge();
	}
} );

/* ------------------------------------------------------------ building them again */

/** Every public page's address, the menu's pages first. */
function cvc_speed_addresses(): array {
	$types = array_values( array_diff( get_post_types( [ 'public' => true ] ), [ 'attachment' ] ) );
	// home_url() follows the request running this: a cron run started over http gives http.
	$urls  = [ home_url( '/', cvc_speed_scheme() ) ];
	foreach ( $types as $type ) {
		$urls[] = (string) get_post_type_archive_link( $type );
	}
	foreach ( get_posts( [ 'post_type' => $types, 'post_status' => 'publish', 'has_password' => false, 'numberposts' => -1, 'fields' => 'ids', 'orderby' => 'type', 'order' => 'DESC' ] ) as $id ) {
		$urls[] = (string) get_permalink( $id );
	}
	$urls = array_map( fn( $url ) => set_url_scheme( (string) $url, cvc_speed_scheme() ), $urls );
	$path = fn( string $url ): string => (string) wp_parse_url( $url, PHP_URL_PATH );
	return array_values( array_unique( array_filter( $urls, fn( $url ) => '' !== cvc_speed_file_for( $path( (string) $url ) ) ) ) );
}

/** The public pages not kept yet. */
function cvc_speed_missing(): array {
	return array_values( array_filter( cvc_speed_addresses(), fn( $url ) => ! is_file( cvc_speed_file_for( (string) wp_parse_url( $url, PHP_URL_PATH ) ) ) ) );
}

/**
 * Asks for the pages not yet kept, one at a time, for a few seconds per run. What is missing
 * is read from the folder each time, so an emptying half-way through only means more to do; an
 * address is asked for once per emptying, kept or not.
 */
add_action( 'cvc_speed_warm', function () {
	if ( ! cvc_speed_on() ) {
		return;
	}
	// Should the server stop this run half-way, the next request to reach WordPress resumes it.
	wp_clear_scheduled_hook( 'cvc_speed_warm' );
	wp_schedule_single_event( time() + 60, 'cvc_speed_warm' );

	$round = cvc_speed_round();
	$tried = (array) get_option( 'cvc_speed_tried', [] );
	$tried = ( $tried['round'] ?? null ) === $round ? (array) ( $tried['urls'] ?? [] ) : [];
	$left  = array_values( array_diff( cvc_speed_missing(), $tried ) );
	$until = time() + 12;
	$fails = 0;
	$note  = '';
	while ( $left && time() < $until ) {
		$url     = (string) array_shift( $left );
		$tried[] = $url;
		$answer  = wp_remote_get( $url, [ 'timeout' => 8, 'redirection' => 0, 'sslverify' => apply_filters( 'https_local_ssl_verify', false ) ] );
		$fails   = is_wp_error( $answer ) ? $fails + 1 : 0;
		// A server that cannot reach itself: visitors fill the pages in as they come.
		if ( $fails >= 3 ) {
			$note = $answer->get_error_message();
			$left = [];
		}
	}

	wp_clear_scheduled_hook( 'cvc_speed_warm' );
	update_option( 'cvc_speed_note', $note, false );
	if ( cvc_speed_round( true ) !== $round ) {
		$left = [ 'emptied meanwhile' ];
	} else {
		update_option( 'cvc_speed_tried', [ 'round' => $round, 'urls' => $tried ], false );
	}
	if ( $left ) {
		wp_schedule_single_event( time(), 'cvc_speed_warm' );
		// Started from here, once this run has let go of the cron lock: with every page kept, no
		// visit reaches PHP to start the next run.
		add_action( 'shutdown', 'cvc_speed_next_run', 100 );
	}
} );

function cvc_speed_next_run(): void {
	wp_remote_post( site_url( 'wp-cron.php', cvc_speed_scheme() ), [ 'timeout' => 0.01, 'blocking' => false, 'sslverify' => apply_filters( 'https_local_ssl_verify', false ) ] );
}

register_deactivation_hook( CVC_DIR . 'claudiavalsells-content.php', function () {
	cvc_speed_turn( false );
} );

/* ------------------------------------------------------------ the admin's buttons */

add_action( 'admin_post_cvc_speed', function () {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( esc_html__( 'Only an administrator can do this.', 'claudiavalsells' ), '', [ 'response' => 403 ] );
	}
	check_admin_referer( 'cvc_speed' );
	$do = sanitize_key( $_POST['do'] ?? '' );
	if ( 'on' === $do ) {
		// Only after the admin's browser was handed the trial page by the trial rules.
		$done = 'ok' === ( $_POST['probe'] ?? '' ) && cvc_speed_turn( true ) ? 'on' : 'failed';
	} elseif ( 'off' === $do ) {
		cvc_speed_turn( false );
		$done = 'off';
	} else {
		cvc_speed_empty();
		$done = 'emptied';
	}
	wp_safe_redirect( admin_url( 'tools.php?page=cvc-site-check&speed=' . $done . '#cvc-speed' ) );
	exit;
} );

/** The section of Tools → Site check. */
function cvc_speed_section(): void {
	$on    = cvc_speed_on();
	$done  = isset( $_GET['speed'] ) ? sanitize_key( $_GET['speed'] ) : '';
	$probe = $on && cvc_speed_rules_written() ? '' : cvc_speed_probe();
	$notes = [
		'on'      => [ 'success', __( 'Fast pages are on.', 'claudiavalsells' ) ],
		'off'     => [ 'success', __( 'Fast pages are off.', 'claudiavalsells' ) ],
		'emptied' => [ 'success', __( 'The kept pages were emptied; they are being built again.', 'claudiavalsells' ) ],
		'failed'  => [ 'error', __( 'Fast pages could not be turned on: the site’s .htaccess file cannot be written.', 'claudiavalsells' ) ],
	];
	?>
	<h2 id="cvc-speed"><?php esc_html_e( 'Fast pages', 'claudiavalsells' ); ?></h2>
	<?php if ( isset( $notes[ $done ] ) ) : ?>
		<div class="notice notice-<?php echo esc_attr( $notes[ $done ][0] ); ?> inline"><p><?php echo esc_html( $notes[ $done ][1] ); ?></p></div>
	<?php endif; ?>
	<p><?php esc_html_e( 'Keeps a finished copy of every public page, which the server hands out without building it again, and tells browsers to keep pictures, fonts, styles and scripts. The copies are emptied by themselves whenever anything is saved.', 'claudiavalsells' ); ?></p>
	<p><strong>
		<?php
		if ( $on && '' === $probe ) {
			$all     = count( cvc_speed_addresses() );
			$missing = count( cvc_speed_missing() );
			$note    = (string) get_option( 'cvc_speed_note', '' );
			/* translators: 1: number of public pages kept, 2: number of public pages. */
			printf( esc_html__( 'On: %1$d of %2$d pages kept.', 'claudiavalsells' ), $all - $missing, $all );
			if ( '' !== $note ) {
				/* translators: %s: the error the server gave. */
				echo ' ' . esc_html( sprintf( __( 'The site could not ask for its own pages (%s); each is kept the first time someone visits it.', 'claudiavalsells' ), $note ) );
			} elseif ( $missing ) {
				echo ' ' . esc_html__( 'The rest are being built.', 'claudiavalsells' );
			}
		} elseif ( $on ) {
			esc_html_e( 'On, but the server’s rules are missing or out of date: press “Turn on fast pages” again.', 'claudiavalsells' );
		} else {
			esc_html_e( 'Fast pages are off.', 'claudiavalsells' );
		}
		?>
	</strong></p>
	<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" data-cvc-speed data-probe="<?php echo esc_url( $probe ); ?>">
		<input type="hidden" name="action" value="cvc_speed" />
		<input type="hidden" name="probe" value="" />
		<?php wp_nonce_field( 'cvc_speed' ); ?>
		<p>
			<?php if ( '' !== $probe ) : ?>
				<button type="submit" name="do" value="on" class="button button-primary"><?php esc_html_e( 'Turn on fast pages', 'claudiavalsells' ); ?></button>
			<?php endif; ?>
			<?php if ( $on ) : ?>
				<button type="submit" name="do" value="empty" class="button"><?php esc_html_e( 'Empty the kept pages', 'claudiavalsells' ); ?></button>
				<button type="submit" name="do" value="off" class="button"><?php esc_html_e( 'Turn off', 'claudiavalsells' ); ?></button>
			<?php endif; ?>
		</p>
		<p class="description" data-cvc-speed-note hidden><?php esc_html_e( 'The server did not accept the rules in a trial, so nothing was changed. Ask the host whether .htaccess rewrite rules are allowed.', 'claudiavalsells' ); ?></p>
	</form>
	<script>
	( function () {
		var form = document.querySelector( '[data-cvc-speed]' );
		if ( ! form ) return;
		form.addEventListener( 'submit', function ( event ) {
			var button = event.submitter;
			if ( ! button || 'on' !== button.value || 'ok' === form.elements.probe.value ) return;
			event.preventDefault();
			button.disabled = true;
			fetch( form.dataset.probe, { cache: 'no-store', credentials: 'omit' } )
				.then( function ( r ) { return r.ok ? r.text() : ''; } )
				.catch( function () { return ''; } )
				.then( function ( text ) {
					button.disabled = false;
					if ( 'cv-speed-ok' !== text.trim() ) {
						form.querySelector( '[data-cvc-speed-note]' ).hidden = false;
						return;
					}
					form.elements.probe.value = 'ok';
					form.requestSubmit( button );
				} );
		} );
	}() );
	</script>
	<?php
}
