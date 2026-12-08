<?php
/** Reading the entries — the theme's one layer over WordPress's data. */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function cv_meta( int $id, string $key, $default = '' ) {
	$value = get_post_meta( $id, $key, true );
	return ( '' === $value || null === $value || false === $value ) ? $default : $value;
}

/**
 * A post's content rendered block by block, with every picture handed to
 * `$image` — `(int $attachment, string $caption) => string` — instead of
 * being drawn where it stands.
 */
function cv_render_content( WP_Post $post, callable $image ): string {
	$out  = '';
	$walk = function ( array $blocks ) use ( &$walk, &$out, $image ) {
		foreach ( $blocks as $block ) {
			$name = $block['blockName'];
			if ( 'core/image' === $name ) {
				$id = (int) ( $block['attrs']['id'] ?? 0 );
				if ( $id ) {
					$caption = preg_match( '#<figcaption[^>]*>(.*?)</figcaption>#s', $block['innerHTML'] ?? '', $m ) ? wp_strip_all_tags( $m[1] ) : '';
					$out .= $image( $id, trim( $caption ) );
				}
				continue;
			}
			if ( 'core/gallery' === $name ) {
				$walk( $block['innerBlocks'] ?? [] );
				continue;
			}
			// A group is the wrapper its style names (the thanks at a sheet's foot), around its own blocks.
			if ( 'core/group' === $name ) {
				$class = implode( ' ', array_map( 'sanitize_html_class', preg_split( '/\s+/', trim( (string) ( $block['attrs']['className'] ?? '' ) ) ) ) );
				$out  .= '' !== $class ? '<div class="' . esc_attr( $class ) . '">' : '<div>';
				$walk( $block['innerBlocks'] ?? [] );
				$out .= '</div>';
				continue;
			}
			if ( null === $name ) {
				$html = trim( $block['innerHTML'] ?? '' );
				if ( '' !== $html ) {
					$out .= wpautop( $html );
				}
				continue;
			}
			$out .= cv_bare_block( render_block( $block ) );
		}
	};
	$walk( parse_blocks( $post->post_content ) );
	return trim( $out );
}

/** A rendered block without the class the editor stamps on it. */
function cv_bare_block( string $html ): string {
	return (string) preg_replace_callback(
		'/\sclass="([^"]*)"/',
		function ( array $m ): string {
			$kept = array_filter( explode( ' ', $m[1] ), fn( string $c ) => '' !== $c && ! str_starts_with( $c, 'wp-block-' ) );
			return $kept ? ' class="' . implode( ' ', $kept ) . '"' : '';
		},
		$html
	);
}

/**
 * The text of an entry on one side, its pictures (ids, with any caption typed in
 * the editor) on the other.
 */
function cv_content_parts( WP_Post $post ): array {
	static $cache = [];
	if ( isset( $cache[ $post->ID ] ) ) {
		return $cache[ $post->ID ];
	}
	$images = [];
	$text   = cv_render_content( $post, function ( int $id, string $caption ) use ( &$images ) {
		// A picture deleted from the library leaves its id behind in the block; it is not a figure
		// any more, and not counted as one.
		if ( ! isset( $images[ $id ] ) && 'attachment' === get_post_type( $id ) ) {
			$images[ $id ] = [ 'id' => $id, 'caption' => $caption ];
		}
		return '';
	} );
	return $cache[ $post->ID ] = [ 'text' => $text, 'images' => array_values( $images ) ];
}

/* ----------------------------------------------------------------- works */

function cv_works(): array {
	return function_exists( 'cvc_works' ) ? cvc_works() : [];
}

/** A painting, as the grid, the lightbox and its own page need it. */
function cv_work( WP_Post $p ): array {
	static $cache = [];
	if ( isset( $cache[ $p->ID ] ) ) {
		return $cache[ $p->ID ];
	}
	$parts = cv_content_parts( $p );
	$cover = (int) get_post_thumbnail_id( $p );
	$photo = (int) cv_meta( $p->ID, '_cv_photo_id', 0 );
	if ( $photo && 'attachment' !== get_post_type( $photo ) ) {
		$photo = 0;
	}
	$views = array_values( array_filter( $parts['images'], fn( $i ) => $i['id'] !== $cover && $i['id'] !== $photo ) );
	$year  = (int) cv_meta( $p->ID, '_cv_year', 0 );

	$lines     = cv_caption_lines( $parts['text'] );
	$reference = (string) cv_meta( $p->ID, '_cv_reference' );
	if ( '' === $reference && preg_match( '/^([a-z]{1,3}\d{2,4})\b/i', $lines[0] ?? '', $m ) ) {
		$reference = strtoupper( $m[1] );
	}
	$dimensions = (string) cv_meta( $p->ID, '_cv_dimensions' );
	$materials  = (string) cv_meta( $p->ID, '_cv_materials' );
	// The panel's fields are what the page shows; an entry without them falls back on its text.
	$collection = (string) cv_meta( $p->ID, '_cv_collection' );
	if ( '' === $collection && preg_match( '/\bcv\s?((?:19|20)\d{2})\b/i', implode( ' ', $lines ), $m ) ) {
		$collection = 'CV' . $m[1];
	}
	$size       = cv_size_of( $dimensions );
	$technique  = '' !== $materials ? $materials : cv_technique_of( $lines, $materials );

	return $cache[ $p->ID ] = [
		'id'         => $p->ID,
		'slug'       => $p->post_name,
		'title'      => cv_work_title( get_the_title( $p ), $reference, $size ),
		// What its label says: reference and collection code, then size, then technique.
		'caption'    => array_values( array_filter( [ implode( ', ', array_filter( [ $reference, $collection ] ) ), $size, $technique ] ) ),
		'url'        => get_permalink( $p ),
		'year'       => $year ?: null,
		'dimensions' => $dimensions,
		'materials'  => $materials,
		'reference'  => $reference,
		'collection' => $collection,
		'size'       => $size,
		'technique'  => $technique,
		'available'  => (bool) get_post_meta( $p->ID, '_cv_available', true ),
		'plate'      => (bool) get_post_meta( $p->ID, '_cv_plate', true ),
		'image'      => $cover,
		'photo'      => $photo && $photo !== $cover ? $photo : 0,
		'views'      => $views,
		'text'       => $parts['text'],
	];
}

/**
 * A painting's name on the site, as `workTitle` in src/content/title.ts: its
 * reference (the Inventory reference field, "L569") when it has one; else its
 * own title if that is a real name; and in place of "Untitled", or of a title
 * that only says what it is made of, its size.
 */
function cv_work_title( string $title, string $reference, string $size ): string {
	if ( '' !== $reference ) {
		return $reference;
	}
	if ( ! preg_match( '/^(?:untitled$|acrylic|gouache|goauche|collage|mixed|oil\b|(?:recent )?works\b)/i', $title ) ) {
		return $title;
	}
	return '' !== $size ? $size : $title;
}

/** Its size, always with its unit: a few were typed as "100 × 80". */
function cv_size_of( string $dimensions ): string {
	return preg_match( '/\d$/', $dimensions ) ? "$dimensions cm" : $dimensions;
}

/** The technique as the caption names it in English, for an entry whose Materials field is empty. */
function cv_technique_of( array $lines, string $materials ): string {
	$technique = '/\b(mixed media|mix media|mixed technique|acrylic paint|acrylic|oil|collage and gouache|gouache and collage|goauche and collage|gouache|goauche)\s+on\s+(canvas|linen|paper)\b/i';
	if ( preg_match( $technique, implode( "\n", $lines ), $m ) ) {
		$said = strtolower( "{$m[1]} on {$m[2]}" );
		$said = preg_replace( [ '/^mix media/', '/goauche/' ], [ 'mixed media', 'gouache' ], $said, 1 );
		return ucfirst( $said );
	}
	return preg_match( '/\bsobre\b/i', $materials ) ? '' : $materials;
}

/**
 * A painting's caption as Claudia wrote it, line for line and in her order: a
 * line per paragraph or break of the work's text (`captionLines` in
 * src/content/caption.ts).
 */
function cv_caption_lines( string $html ): array {
	$lines = [];
	foreach ( preg_split( '#</p>|<br\s*/?>#i', $html ) as $part ) {
		$line = trim( preg_replace( '/\s+/u', ' ', html_entity_decode( wp_strip_all_tags( $part ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) ) );
		if ( '' !== $line && 'null' !== $line ) {
			$lines[] = $line;
		}
	}
	return $lines;
}

/** Alt text for a work's picture, built from its own facts where the library has none. */
function cv_describe( array $work, string $alt ): string {
	if ( '' !== trim( $alt ) ) {
		return $alt;
	}
	$facts = array_filter( [ $work['materials'], $work['dimensions'], $work['year'] ? (string) $work['year'] : '' ] );
	$by    = 'Painting by Claudia Valsells.';
	return $facts ? "{$work['title']} — " . implode( ', ', $facts ) . ". $by" : "{$work['title']}. $by";
}

/** The years with works in them, newest first, each with its colour. */
function cv_years(): array {
	static $years = null;
	if ( null !== $years ) {
		return $years;
	}
	$colours = function_exists( 'cvc_year_colours' ) ? cvc_year_colours() : [];
	$counts  = [];
	foreach ( cv_works() as $p ) {
		$y = (int) cv_meta( $p->ID, '_cv_year', 0 );
		if ( $y ) {
			$counts[ $y ] = ( $counts[ $y ] ?? 0 ) + 1;
		}
	}
	krsort( $counts );
	$years = [];
	foreach ( $counts as $y => $count ) {
		$years[] = [ 'year' => $y, 'colour' => $colours[ $y ] ?? '#8d8d87', 'count' => $count ];
	}
	return $years;
}

/* ----------------------------------------------------- exhibitions, projects */

const CV_KIND_LABELS = [ 'solo' => 'Solo show', 'group' => 'Group show', 'fair' => '' ];

/** An exhibition, for the list row and the panel. */
function cv_exhibition( WP_Post $p ): array {
	static $cache = [];
	if ( isset( $cache[ $p->ID ] ) ) {
		return $cache[ $p->ID ];
	}
	$parts  = cv_content_parts( $p );
	$cover  = (int) get_post_thumbnail_id( $p );
	$images = $parts['images'];
	if ( $cover && ! in_array( $cover, array_column( $images, 'id' ), true ) ) {
		array_unshift( $images, [ 'id' => $cover, 'caption' => '' ] );
	}
	$kind    = (string) cv_meta( $p->ID, '_cv_kind' );
	$year    = (int) cv_meta( $p->ID, '_cv_year', 0 );
	$yearEnd = (int) cv_meta( $p->ID, '_cv_year_end', 0 );
	$commission = sanitize_title( (string) cv_meta( $p->ID, '_cv_commission' ) );

	return $cache[ $p->ID ] = [
		'id'      => $p->ID,
		'slug'    => $p->post_name,
		'title'   => get_the_title( $p ),
		'url'     => get_permalink( $p ),
		'year'    => $year ?: null,
		'yearEnd' => $yearEnd ?: null,
		'venue'   => (string) cv_meta( $p->ID, '_cv_venue' ),
		'from'    => (string) cv_meta( $p->ID, '_cv_from' ),
		'to'      => (string) cv_meta( $p->ID, '_cv_to' ),
		'kindKey' => $kind,
		'kind'    => CV_KIND_LABELS[ $kind ] ?? '',
		'note'    => (string) cv_meta( $p->ID, '_cv_note' ),
		// The commissioned project whose sheet the row opens, and the row's own anchor.
		'commission' => $commission,
		'row'     => 'row-' . ( $commission ?: $p->post_name ),
		// The sheet's own masthead, where it differs from the list's line.
		'heading'  => (string) cv_meta( $p->ID, '_cv_heading' ),
		'lines'    => array_values( array_filter( array_map( 'trim', explode( "\n", (string) cv_meta( $p->ID, '_cv_lines' ) ) ), 'strlen' ) ),
		'pageWhen' => (string) cv_meta( $p->ID, '_cv_page_when' ),
		'artists'  => (string) cv_meta( $p->ID, '_cv_artists' ),
		'answers'  => (string) cv_meta( $p->ID, '_cv_answers' ),
		'images'  => $images,
		'text'    => $parts['text'],
		// A show with text or pictures opens as a page; one with neither is a line in the list.
		'hasPage' => '' !== $parts['text'] || count( $images ) > 0,
	];
}

/** A commissioned project, for the list row and the panel. */
function cv_project( WP_Post $p ): array {
	static $cache = [];
	if ( isset( $cache[ $p->ID ] ) ) {
		return $cache[ $p->ID ];
	}
	$parts  = cv_content_parts( $p );
	$cover  = (int) get_post_thumbnail_id( $p );
	$images = $parts['images'];
	if ( $cover && ! in_array( $cover, array_column( $images, 'id' ), true ) ) {
		array_unshift( $images, [ 'id' => $cover, 'caption' => '' ] );
	}
	$year = (int) cv_meta( $p->ID, '_cv_year', 0 );
	return $cache[ $p->ID ] = [
		'id'     => $p->ID,
		'slug'   => $p->post_name,
		'title'  => get_the_title( $p ),
		'url'    => get_permalink( $p ),
		'year'   => $year ?: null,
		'when'   => (string) cv_meta( $p->ID, '_cv_when' ) ?: ( $year ? (string) $year : '' ),
		'images' => $images,
		'text'   => $parts['text'],
		// The masthead of its own page, where it differs from the index line.
		'heading'  => (string) cv_meta( $p->ID, '_cv_heading' ),
		'lines'    => array_values( array_filter( array_map( 'trim', explode( "\n", (string) cv_meta( $p->ID, '_cv_lines' ) ) ), 'strlen' ) ),
		'pageWhen' => (string) cv_meta( $p->ID, '_cv_page_when' ),
	];
}

/* -------------------------------------------------------------- what's color */

/** An edition with the people who answered in words, in their listed order. */
function cv_edition( WP_Post $p ): array {
	static $cache = [];
	if ( isset( $cache[ $p->ID ] ) ) {
		return $cache[ $p->ID ];
	}
	$numeral   = (string) cv_meta( $p->ID, '_cv_numeral' ) ?: strtoupper( $p->post_name );
	$statement = cv_content_parts( $p )['text'];
	$intro     = (string) cv_meta( $p->ID, '_cv_intro' );

	// Claudia's paragraphs one at a time, for the composed sheets, which set them between the
	// entries by position.
	preg_match_all( '#<p\b[^>]*>(.*?)</p>#su', $statement, $m );
	$says = array_values( array_filter( array_map( 'trim', $m[1] ), fn( $s ) => '' !== wp_strip_all_tags( $s ) ) );

	// Everyone filed under the edition is on its roster, the names across the top of its page;
	// only the ones who answered have an entry below, and so only they get an id for a name to
	// point at.
	$people  = [];
	$roster  = [];
	$answers = function_exists( 'cvc_answers' ) ? cvc_answers( $p ) : [];
	foreach ( $answers as $a ) {
		$text     = cv_content_parts( $a )['text'];
		$answered = '' !== trim( wp_strip_all_tags( $text ) );
		$person   = [
			'name'       => get_the_title( $a ),
			'role'       => (string) cv_meta( $a->ID, '_cv_role' ),
			'alias'      => (string) cv_meta( $a->ID, '_cv_alias' ),
			'code'       => (string) cv_meta( $a->ID, '_cv_code' ),
			'colourName' => (string) cv_meta( $a->ID, '_cv_colour_name' ),
			'swatch'     => (string) cv_meta( $a->ID, '_cv_swatch' ),
			'answer'     => $text,
			'inImages'   => (bool) get_post_meta( $a->ID, '_cv_in_images', true ),
			'edition'    => $numeral,
			'id'         => $answered ? cv_id_for( get_the_title( $a ) ) : '',
			'url'        => get_permalink( $p ),
		];
		$person['colour'] = cv_swatch_for( $person );
		$roster[]         = $person;
		if ( $answered ) {
			$people[] = $person;
		}
	}

	// The edition's text as the opening view sets it: the writing in full, shown cut after the
	// words in "cut" until the reader asks for more.
	$source = '' !== trim( $intro ) ? cv_bare_block( do_blocks( $intro ) ) : $statement;
	if ( '' !== trim( $intro ) && ! preg_match( '#<p\b#i', $source ) ) {
		$source = wpautop( $source );
	}
	preg_match_all( '#<p\b[^>]*>(.*?)</p>#su', $source, $fm );
	$full = array_values( array_filter( array_map( 'trim', $fm[1] ), fn( $s ) => '' !== wp_strip_all_tags( $s ) ) );
	$cut    = trim( (string) cv_meta( $p->ID, '_cv_opening_cut' ) );
	$teaser = [];
	foreach ( $full as $para ) {
		// Searched in the paragraph's text as read, entities decoded; the opening texts are plain,
		// and a paragraph with markup in it is kept whole rather than cut through a tag.
		$text = html_entity_decode( wp_strip_all_tags( $para ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
		$at   = '' !== $cut ? mb_strpos( $text, $cut ) : false;
		if ( false === $at ) {
			$teaser[] = $para;
			continue;
		}
		$teaser[] = wp_strip_all_tags( $para ) === $para ? esc_html( mb_substr( $text, 0, $at + mb_strlen( $cut ) ) ) : $para;
		break;
	}

	return $cache[ $p->ID ] = [
		'id'           => $p->ID,
		'numeral'      => $numeral,
		'slug'         => $p->post_name,
		'url'          => get_permalink( $p ),
		'title'        => get_the_title( $p ),
		'intro'        => $intro ? cv_bare_block( trim( do_blocks( $intro ) ) ) : $statement,
		'statement'    => $statement,
		'says'         => $says,
		'sourceTitle'  => (string) cv_meta( $p->ID, '_cv_source_title' ),
		'participants' => $people,
		'roster'       => $roster,
		'opening'      => $full ? [
			'heading' => 'WHAT’S COLOR (' . $numeral . ')',
			'align'   => 'justify' === cv_meta( $p->ID, '_cv_opening_align' ) ? 'justify' : 'left',
			'teaser'  => $teaser,
			'full'    => $full,
		] : null,
	];
}

/** The editions, newest first, as the pages are built. */
function cv_editions(): array {
	static $editions = null;
	if ( null === $editions ) {
		$editions = array_map( 'cv_edition', function_exists( 'cvc_editions' ) ? cvc_editions() : [] );
	}
	return $editions;
}

/* ------------------------------------------------------------ about, chart */

/**
 * About: the card, the biography with its photographs, the record of shows read
 * out of the exhibitions, the collections and the closing line.
 */
function cv_about(): array {
	static $about = null;
	if ( null !== $about ) {
		return $about;
	}
	// The page as it is being looked at when it is the one being previewed; otherwise only as
	// published — a draft of About is not on every page.
	$page = is_page( 'about' ) ? get_queried_object() : get_page_by_path( 'about' );
	if ( $page && 'publish' !== $page->post_status && ! is_preview() ) {
		$page = null;
	}
	$id = $page ? $page->ID : 0;

	// Every photograph on the page goes into one row after the opening paragraph, wherever it
	// stands in the editor — Image blocks or a Gallery, in their order.
	$images = [];
	$text   = $page ? cv_render_content( $page, function ( int $image ) use ( &$images ): string {
		// A picture deleted from the media library leaves its id behind in the block, and the same
		// picture placed twice is one photograph.
		if ( 'attachment' === get_post_type( $image ) && cv_image_data( $image ) && ! in_array( $image, $images, true ) ) {
			$images[] = $image;
		}
		return '';
	} ) : '';
	// The opening paragraph is the lead, set in capitals: the first paragraph, whether or not it
	// was given the class in the editor, and wherever it stands — anything put before it (a
	// heading, say) follows the photographs.
	$lead = '';
	$rest = $text;
	if ( preg_match( '#^(.*?)(<p\b[^>]*>.*?</p>)(.*)$#s', $text, $m ) ) {
		$m = [ $m[0], $m[2], trim( $m[1] . $m[3] ) ];
		$lead = preg_replace_callback( '#^<p\b([^>]*)>#', function ( array $tag ): string {
			if ( preg_match( '#\bclass="([^"]*)"#', $tag[1], $c ) ) {
				return str_contains( " {$c[1]} ", ' about-lead ' ) ? $tag[0] : str_replace( $c[0], 'class="' . trim( "about-lead {$c[1]}" ) . '"', $tag[0] );
			}
			return '<p class="about-lead"' . $tag[1] . '>';
		}, $m[1] );
		$rest = trim( $m[2] );
	}

	$emails      = array_values( array_filter( array_map( 'trim', preg_split( '/\R/', (string) cv_meta( $id, '_cv_emails' ) ) ) ) );
	$collections = [];
	foreach ( preg_split( '/\R/', (string) cv_meta( $id, '_cv_collections' ) ) as $line ) {
		$bits = array_map( 'trim', explode( '|', $line, 2 ) );
		if ( '' !== $bits[0] ) {
			$collections[] = [ 'name' => $bits[0], 'place' => $bits[1] ?? '' ];
		}
	}

	// The record, in three columns, each line read off an exhibition entry.
	$columns = [
		'solo'  => [ 'heading' => 'Solo exhibitions', 'shows' => [], 'wide' => false ],
		'group' => [ 'heading' => 'Group exhibitions', 'shows' => [], 'wide' => false ],
		'fair'  => [ 'heading' => 'Art fairs', 'shows' => [], 'wide' => true ],
	];
	$exhibitions = function_exists( 'cvc_exhibitions' ) ? cvc_exhibitions() : [];
	foreach ( $exhibitions as $post ) {
		$e = cv_exhibition( $post );
		if ( ! isset( $columns[ $e['kindKey'] ] ) ) {
			continue;
		}
		$month = fn( string $s ) => trim( preg_replace( '/\s*\d+\s*$/', '', $s ) );
		$year  = $e['yearEnd'] ? min( $e['year'], $e['yearEnd'] ) : $e['year'];
		$when  = (string) $year;
		if ( $e['from'] ) {
			$when .= ' ' . $month( $e['from'] ) . ( $e['to'] ? ' - ' . $month( $e['to'] ) : '' );
		}
		// What kind of show (or, at a fair, who took her) in the regular weight, then where in
		// the light one: `entry` in src/content/about.ts, so both read the list the same way.
		$lines = [];
		if ( 'fair' === $e['kindKey'] ) {
			$bits  = array_map( 'trim', explode( ',', $e['venue'] ) );
			$who   = array_shift( $bits );
			$place = implode( ', ', $bits );
			if ( '' !== (string) $who ) {
				$lines[] = $who;
			}
		} else {
			$kind = cv_show_kind( $e['venue'] );
			if ( $kind ) {
				$lines[] = rtrim( $kind['kind'], ',' );
			}
			$place = rtrim( cv_show_place( $e['venue'] ), ',' );
		}
		$columns[ $e['kindKey'] ]['shows'][] = [
			'when'   => $when,
			'title'  => (string) preg_replace( '/[\s,]+$/u', '', html_entity_decode( $e['title'], ENT_QUOTES | ENT_HTML5, 'UTF-8' ) ),
			'lines'  => $lines,
			'places' => '' !== $place ? [ $place ] : [],
			'row'    => $e['row'],
		];
	}

	return $about = [
		'card'        => [
			'name'   => get_bloginfo( 'name' ),
			'city'   => (string) cv_meta( $id, '_cv_city', 'Barcelona' ),
			'year'   => (string) cv_meta( $id, '_cv_born', '1969' ),
			'emails' => $emails,
		],
		'lead'        => $lead,
		'rest'        => $rest,
		'images'      => $images,
		'record'      => array_values( array_filter( $columns, fn( $c ) => count( $c['shows'] ) > 0 ) ),
		'collections' => $collections,
		'copyright'   => (string) cv_meta( $id, '_cv_copyright', '© All Rights Reserved' ),
		'url'         => $page ? get_permalink( $page ) : home_url( '/#about' ),
	];
}

/**
 * The chart's twenty-three bands, as the designer measured them, unless the page
 * says otherwise.
 */
const CV_BANDS = [
	'#b15f60', '#fbc644', '#f1d8ae', '#fafafa', '#3b5741', '#8d2530',
	'#e83a41', '#e4630e', '#5aba9f', '#b73933', '#b7b39e', '#fbbe41',
	'#cb6c42', '#eb5d41', '#a8a595', '#254e9d', '#006780', '#6d69a4',
	'#d69a2a', '#ec692b', '#85709d', '#5c7e52', '#a9a2a1',
];

/**
 * The Colour Chart page as the designer's sheet sets it — the reading
 * src/content/colour-chart.ts makes of its source, made here of the page.
 */
function cv_chart( ?WP_Post $page = null ): array {
	$page  = $page ?: get_page_by_path( 'color-chart' );
	$id    = $page ? $page->ID : 0;
	$parts = $page ? cv_content_parts( $page ) : [ 'text' => '', 'images' => [] ];

	$bands = [];
	foreach ( preg_split( '/\R/', (string) cv_meta( $id, '_cv_bands' ) ) as $line ) {
		$line = strtolower( trim( $line ) );
		if ( preg_match( '/^#[0-9a-f]{6}$/', $line ) ) {
			$bands[] = $line;
		}
	}

	$plain  = fn( string $markup ): string => trim( (string) preg_replace( '/[\s\p{Z}]+/u', ' ', html_entity_decode( (string) preg_replace( '/<[^>]+>/', ' ', $markup ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) ) );
	$opens  = function ( string $text, array $patterns ): bool {
		foreach ( $patterns as $pattern ) {
			if ( preg_match( $pattern, $text ) ) {
				return true;
			}
		}
		return false;
	};
	$moved    = [ '/^cost\b/i', '/^make your order\b/i' ];
	$withheld = [ '#^\d{4}\s*/\s*\d{4}$#', '/^artist colou?r chart\b/i', '/^images:/i', '/^\#\d/' ];
	$headings = [ '/^features\b/i', '/^technical characteristics\b/i', '/^about a colou?r chart\b/i' ];

	// The price as she wrote it in the text, "60,50€", comma and all, wherever its `cost`
	// paragraph stands: the figure the page falls back on when the Price field is empty.
	$cost = '';
	preg_match_all( '#<p\b[^>]*>(.*?)</p>#s', $parts['text'], $found );
	foreach ( $found[1] as $paragraph ) {
		$text = $plain( $paragraph );
		if ( preg_match( '/^cost\b/i', $text ) ) {
			$cost = preg_match( '/\d[\d.,]*\s*€/u', $text, $figure ) ? (string) preg_replace( '/\s+/u', '', $figure[0] ) : '';
			break;
		}
	}

	// The statement: what stands before the first Heading block, paragraph by paragraph, until
	// one of them is a heading.
	$statement = [];
	preg_match_all( '#<p\b[^>]*>(.*?)</p>#s', (string) preg_split( '/<h[1-6]\b/i', $parts['text'], 2 )[0], $found );
	foreach ( $found[1] as $paragraph ) {
		$paragraph = trim( $paragraph );
		$text      = $plain( $paragraph );
		if ( '' === $text || $opens( $text, $moved ) || $opens( $text, $withheld ) ) {
			continue;
		}
		if ( $opens( $text, $headings ) ) {
			break;
		}
		// The designer's one line break, after the colon: "a source of knowledge, a way of life!" is
		// the answer to it and belongs under it.
		if ( ! str_contains( $paragraph, '<' ) ) {
			$paragraph = (string) preg_replace( '/\s+(?=a source of knowledge)/i', '<br />', $paragraph, 1 );
		}
		// "Color", not "colour": the page is set American, as the chart itself is lettered, however
		// the text was typed.
		$statement[] = str_replace( [ 'Colour', 'colour' ], [ 'Color', 'color' ], $paragraph );
	}

	// The sections under it: each Heading block and the paragraphs that follow it, down to the next.
	$sections = [];
	foreach ( array_slice( preg_split( '#(?=<h[1-6]\b)#i', $parts['text'] ) ?: [], 1 ) as $part ) {
		if ( ! preg_match( '#^<h[1-6]\b[^>]*>(.*?)</h[1-6]>#is', $part, $heading ) ) {
			continue;
		}
		preg_match_all( '#<p\b[^>]*>(.*?)</p>#s', $part, $found );
		$blocks = array_values( array_filter( array_map( 'trim', $found[1] ), fn( string $b ): bool => '' !== $plain( $b ) ) );
		if ( $blocks ) {
			$sections[] = [ 'title' => $plain( $heading[1] ), 'blocks' => $blocks ];
		}
	}

	return [
		'statement'   => $statement,
		'sections'    => $sections,
		'price'       => (string) cv_meta( $id, '_cv_price' ) ?: $cost,
		'bands'       => $bands ?: CV_BANDS,
		// Only pictures the library can still draw: one deleted since, or never measured, is not a
		// photograph to open a sheet on.
		'photographs' => array_values( array_filter( $parts['images'], fn( array $image ): bool => null !== cv_image_data( $image['id'] ) ) ),
	];
}
