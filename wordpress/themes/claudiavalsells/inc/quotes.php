<?php
/** One quotation mark across the site: a single ‘ to open and ’ to close (src/content/quotes.ts). */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const CV_QUOTE_INLINE = [
	'a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'kbd', 'mark', 'q', 's', 'samp',
	'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr', 'picture', 'img', 'source', 'svg',
];

const CV_QUOTE_ENTITIES = [
	'&quot;' => '"', '&#34;' => '"', '&#x22;' => '"', '&#39;' => "'", '&#x27;' => "'", '&apos;' => "'",
	'&laquo;' => '«', '&raquo;' => '»', '&ldquo;' => '“', '&rdquo;' => '”', '&lsquo;' => '‘', '&rsquo;' => '’',
	'&#171;' => '«', '&#187;' => '»', '&#8216;' => '‘', '&#8217;' => '’', '&#8220;' => '“', '&#8221;' => '”',
];

/* The white space the static build's pass counts, spelled out: PHP's \s under /u is wider. */
const CV_QUOTE_WS      = '\t\n\x0B\f\r \x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}';
const CV_QUOTE_MARK    = '/[«»“”"‘’\'`]/u';
const CV_QUOTE_SINGLE  = [ '‘', '’', "'", '`' ];
const CV_QUOTE_OPENING = [ '«', '“', '‘', '`' ];

function cv_quote_decode( string $text ): string {
	static $entity = null;
	$entity ??= '/' . implode( '|', array_map( 'preg_quote', array_keys( CV_QUOTE_ENTITIES ) ) ) . '/i';
	return (string) preg_replace_callback( $entity, fn( $m ) => CV_QUOTE_ENTITIES[ strtolower( $m[0] ) ] ?? $m[0], $text );
}

function cv_quote_space( string $c ): bool {
	return '' !== $c && 1 === preg_match( '/[' . CV_QUOTE_WS . ']/u', $c );
}

/** The page cut into text and tags: comments, scripts, styles and textareas are tags, whole. */
function cv_quote_tokens( string $page ): ?array {
	$found = preg_match_all( '~<!--[\s\S]*?-->|<(script|style|textarea)\b[\s\S]*?</\1\s*>|</?([a-zA-Z][\w-]*)[^>]*>~', $page, $all, PREG_SET_ORDER | PREG_OFFSET_CAPTURE );
	if ( false === $found ) {
		return null;
	}
	$out = [];
	$at  = 0;
	foreach ( $all as $m ) {
		[ $tag, $index ] = $m[0];
		if ( $index > $at ) {
			$out[] = [ 'text' => true, 'value' => substr( $page, $at, $index - $at ) ];
		}
		$raw   = isset( $m[1] ) && '' !== $m[1][0];
		$name  = strtolower( isset( $m[2] ) && '' !== $m[2][0] ? $m[2][0] : ( $raw ? $m[1][0] : '!' ) );
		$name  = $raw ? "raw:$name" : $name;
		$out[] = [ 'text' => false, 'value' => $tag, 'name' => $name, 'breaks' => ! in_array( $name, CV_QUOTE_INLINE, true ) ];
		$at    = $index + strlen( $tag );
	}
	if ( $at < strlen( $page ) ) {
		$out[] = [ 'text' => true, 'value' => substr( $page, $at ) ];
	}
	return $out;
}

function cv_single_quotes( string $page ): string {
	$tokens = cv_quote_tokens( $page );
	if ( null === $tokens ) {
		return $page;
	}
	$ws    = CV_QUOTE_WS;
	$count = count( $tokens );
	$open  = false;
	// The character before the next one read, across inline tags.
	$prev = '';

	for ( $k = 0; $k < $count; $k++ ) {
		$token = $tokens[ $k ];
		if ( ! $token['text'] ) {
			if ( $token['breaks'] ) {
				$prev = ' ';
				// A line break inside a quotation does not end it; anything else does.
				if ( 'br' !== $token['name'] ) {
					$open = false;
				}
			}
			continue;
		}
		$value = $token['value'];
		if ( ! preg_match( CV_QUOTE_MARK, $value ) && ! preg_match( '/&[#A-Za-z0-9_]+;/', $value ) ) {
			if ( '' !== $value ) {
				$prev = (string) mb_substr( $value, -1, 1, 'UTF-8' );
			}
			continue;
		}
		$text = preg_split( '//u', cv_quote_decode( $value ), -1, PREG_SPLIT_NO_EMPTY );
		if ( false === $text ) {
			continue;
		}
		$n   = count( $text );
		$out = [];
		for ( $i = 0; $i < $n; $i++ ) {
			$c = $text[ $i ];
			if ( ! preg_match( CV_QUOTE_MARK, $c ) ) {
				$out[] = $c;
				$prev  = $c;
				continue;
			}
			// A doubled single mark (‘’La luz, ’’) stands for one double mark.
			$width = in_array( $c, CV_QUOTE_SINGLE, true ) && in_array( $text[ $i + 1 ] ?? '', CV_QUOTE_SINGLE, true ) ? 2 : 1;

			// What follows, up to the next block boundary: a few characters are enough.
			$rest = implode( '', array_slice( $text, $i + $width ) );
			for ( $j = $k + 1; $j < $count && mb_strlen( $rest, 'UTF-8' ) < 12; $j++ ) {
				if ( $tokens[ $j ]['text'] ) {
					$rest .= cv_quote_decode( $tokens[ $j ]['value'] );
				} elseif ( $tokens[ $j ]['breaks'] ) {
					$rest .= ' ';
					break;
				}
			}
			$next = '' === $rest ? ' ' : (string) mb_substr( $rest, 0, 1, 'UTF-8' );

			$before = $out;
			while ( $before && cv_quote_space( end( $before ) ) ) {
				array_pop( $before );
			}
			$last_seen = $before ? end( $before ) : ( cv_quote_space( $prev ) ? '' : $prev );

			// Inch marks: a double mark, or two singles, right after a number and followed by the rest of a size.
			if ( ( '"' === $c || 2 === $width ) && preg_match( '/[0-9]/', $last_seen ) && count( $out ) - count( $before ) <= 1
				&& preg_match( "/^[$ws]?(?:x(?![A-Za-z0-9_])|×|inch|in(?![A-Za-z0-9_])|[.,;:)]|\\z)/iu", $rest ) ) {
				array_push( $out, ...array_slice( $text, $i, $width ) );
				$prev = $text[ $i + $width - 1 ];
				$i   += $width - 1;
				continue;
			}

			// An apostrophe: between two letters (What’s, l’os).
			if ( 1 === $width && ( '’' === $c || "'" === $c ) && preg_match( '/[\p{L}\p{N}]/u', $prev ) && preg_match( '/[\p{L}\p{N}]/u', $next ) ) {
				$out[] = '’';
				$prev  = '’';
				continue;
			}

			$space_before = '' === $prev || preg_match( "~[$ws(\\[{–—/-]~u", $prev ) || in_array( $prev, CV_QUOTE_OPENING, true );
			$space_after  = (bool) preg_match( "~[$ws.,;:!?)\\]}…-]~u", $next );
			if ( $space_before && ! $space_after ) {
				$opens = true;
			} elseif ( ! $space_before && $space_after ) {
				$opens = false;
			} elseif ( ! $space_before && ! $space_after ) {
				$opens = ! $open && in_array( $c, CV_QUOTE_OPENING, true ) && ! preg_match( '/[.,;:!?]/', $prev );
			} else {
				// Loose on both sides: it closes the quotation that is open, or opens one, set tight to its words.
				$opens = ! $open;
			}

			if ( $opens ) {
				$out[] = '‘';
				$prev  = '‘';
				$open  = true;
				if ( $space_before && cv_quote_space( $next ) && preg_match( "/[^$ws]/u", $rest ) ) {
					while ( cv_quote_space( $text[ $i + $width ] ?? '' ) ) {
						$i++;
					}
				}
			} else {
				if ( cv_quote_space( $prev ) && $open && $before ) {
					$out = $before;
				}
				$out[] = '’';
				$prev  = '’';
				$open  = false;
			}
			$i += $width - 1;
		}
		$tokens[ $k ]['value'] = implode( '', $out );
	}
	return implode( '', array_column( $tokens, 'value' ) );
}

/*
 * Every page a visitor is served goes through it; the admin, the feeds and the REST API do not.
 * Nor does the sitemap, which is XML: the marks around its declaration's values are not
 * quotations, and curled, no search engine can read the file.
 */
add_action( 'template_redirect', function () {
	if ( is_feed() || is_robots() || is_favicon() || is_embed()
		|| '' !== (string) get_query_var( 'sitemap' ) || '' !== (string) get_query_var( 'sitemap-stylesheet' ) ) {
		return;
	}
	ob_start( fn( string $page ): string => str_starts_with( ltrim( $page ), '<?xml' ) ? $page : cv_single_quotes( $page ) );
}, 0 );
