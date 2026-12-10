<?php
/** The chrome every page shares — src/components/layout.ts. */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Order and wording of the menu, after the designer's mockup — `MENU` in
 * src/components/layout.ts.
 */
function cv_menu(): array {
	return [
		[ 'label' => 'Exhibitions', 'path' => '/exhibitions/', 'phone' => 1 ],
		[ 'label' => 'Artwork', 'path' => '/artwork/', 'phone' => 2 ],
		[ 'label' => 'Commissioned', 'path' => '/commissioned/', 'phone' => 3 ],
		[ 'label' => 'Color Chart', 'path' => '/color-chart/', 'phone' => 4 ],
		[ 'label' => 'About', 'path' => '/about/', 'panel' => 'about', 'phone' => 5 ],
	];
}

/**
 * A word in the bar, already cut into the roll's letters, as the static site's
 * `rolled` writes it (src/components/layout.ts): the letters for the eye, hidden
 * from a screen reader, and the plain word, which a screen reader reads and the
 * phone shows.
 */
function cv_rolled( string $text ): string {
	$letters = '';
	$i       = 0;
	$cell    = 'roll' === cv_chrome()['hover'] ? 'roll' : 'scram';
	foreach ( preg_split( '//u', $text, -1, PREG_SPLIT_NO_EMPTY ) as $ch ) {
		$letters .= '' === trim( $ch )
			? esc_html( $ch )
			: '<span class="' . $cell . '" data-ch="' . esc_attr( $ch ) . '" style="--i: ' . $i++ . '">' . esc_html( $ch ) . '</span>';
	}
	return '<span class="roll-word" aria-hidden="true" style="--n: ' . $i . '">' . $letters . '</span><span class="roll-text">' . esc_html( $text ) . '</span>';
}

/**
 * The button is the phone's whole bar: three bars at the top right, drawn by the
 * stylesheet, which raise the header below as a screen of its own (the theme's
 * client/menu.js).
 */
function cv_top_bar(): string {
	$path = cv_page()['path'];
	$out  = '<button type="button" class="menu-toggle" data-menu-toggle aria-label="Menu" aria-expanded="false" aria-controls="site-menu"><span class="menu-line"></span><span class="menu-line"></span><span class="menu-line"></span></button>'
		. '<header class="top" id="site-menu">'
		// Decoded before it is uppercased, since the site's name arrives already escaped and an
		// entity's letters must not be touched; escaped once after.
		. '<a class="wordmark" href="' . esc_url( home_url( '/' ) ) . '" data-roll>' . cv_rolled( mb_strtoupper( wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES ) ) ) . '</a>'
		. '<a class="top-soon" href="' . esc_url( home_url( '/whats-color/' ) ) . '"' . ( str_starts_with( $path, '/whats-color/' ) ? ' aria-current="page"' : '' ) . ' data-roll>' . cv_rolled( "What\u{2019}s Color?" ) . '</a>'
		. '<nav class="menu" aria-label="Primary">';
	foreach ( cv_menu() as $item ) {
		$out .= sprintf(
			'<a href="%s"%s%s style="--menu-phone: %d" data-roll>%s</a>',
			esc_url( home_url( $item['path'] ) ),
			isset( $item['panel'] ) ? ' data-panel-open="' . esc_attr( $item['panel'] ) . '"' : '',
			$item['path'] === $path ? ' aria-current="page"' : '',
			(int) $item['phone'],
			cv_rolled( $item['label'] )
		);
	}
	return $out . '</nav></header>';
}

/**
 * About opens over whatever page you are on, which stays faintly visible and
 * blurred behind it, and tells itself in four parts as you scroll (the theme's
 * client/about.js): the capitals lead writes itself, the reel of photographs
 * slides in and stops where the designer's sheet sets it, then moves on with the
 * scroll as the rest of the biography writes itself, and the record, the
 * collections and how to reach her come in last.
 */
function cv_about_overlay( bool $open = false ): string {
	$a = cv_about();

	$out = '<section class="about' . ( $open ? ' is-open' : '' ) . '" id="about" data-panel data-panel-url="' . esc_url( $a['url'] ) . '" aria-label="About">'
		. '<div class="about-sheet">'
		. '<div class="about-text">'
		. '<div class="about-opening" data-about-opening><div class="about-stage" data-about-stage>'
		// Who she is, when and where she was born, over the lead (Claudia, Feedback 4).
		. '<p class="about-who">' . esc_html( $a['card']['name'] . ' (' . $a['card']['year'] . ') ' . $a['card']['city'] . ', Spain' ) . '</p>'
		. $a['lead'];
	if ( $a['images'] ) {
		$out .= '<div class="about-reel" data-about-reel><div class="about-reel-track" data-about-track>';
		foreach ( $a['images'] as $image ) {
			$out .= '<button type="button" class="about-reel-item">' . cv_image( $image, cv_about_reel_sizes( $image ) ) . '</button>';
		}
		$out .= '</div>';
		// The reel's own chevrons, back round the loop and on: shown by the script once the
		// photographs overrun the measure.
		if ( count( $a['images'] ) > 1 ) {
			$out .= '<button type="button" class="about-reel-step is-prev" data-about-reel-step="-1" aria-label="Earlier photographs" hidden>'
				. cv_step_chevron( -1 ) . '</button>'
				. '<button type="button" class="about-reel-step is-next" data-about-reel-step="1" aria-label="More photographs" hidden>'
				. cv_step_chevron( 1 ) . '</button>';
		}
		$out .= '</div>';
	}
	$out .= '</div></div>' . $a['rest'] . '</div>'
		. '<div class="about-record">';

	$others = [];
	foreach ( $a['record'] as $group ) {
		if ( ! $group['wide'] ) {
			$others[] = $group['shows'];
		}
	}
	foreach ( $a['record'] as $group ) {
		$out .= '<section class="about-shows' . ( $group['wide'] ? ' is-wide' : '' ) . '">'
			. '<h3 class="about-label">' . esc_html( $group['heading'] ) . '</h3>';
		if ( $group['wide'] ) {
			$n    = cv_about_first_column( $group['shows'], $others );
			$out .= '<div class="about-show-columns">' . cv_about_show_list( array_slice( $group['shows'], 0, $n ) );
			if ( $n < count( $group['shows'] ) ) {
				$out .= cv_about_show_list( array_slice( $group['shows'], $n ) );
			}
			$out .= '</div>';
		} else {
			$out .= cv_about_show_list( $group['shows'] );
		}
		$out .= '</section>';
	}
	if ( $a['collections'] ) {
		$rows = cv_collection_rows();
		$out .= '<section class="about-collections"><h3 class="about-label">Private collections</h3><ul class="about-collection-list">';
		foreach ( $a['collections'] as $c ) {
			$out .= '<li class="about-collection">' . cv_located(
				'<span class="about-collection-name">' . esc_html( $c['name'] ) . '</span>'
					. '<span class="about-collection-place">' . esc_html( $c['place'] ) . '</span>',
				in_array( cv_row_id( $c['name'] ), $rows, true ) ? cv_row_id( $c['name'] ) : ''
			) . '</li>';
		}
		$out .= '</ul></section>';
	}
	$out .= '</div>' . cv_site_foot( 'about-site-foot' ) . '</div>';
	if ( $a['images'] ) {
		$out .= '<div class="about-viewer" data-about-viewer hidden>'
			. '<figure class="about-viewer-plate" data-about-plate></figure>'
			. '<p class="sr-only" data-about-count data-template="Photograph {n} of {total}" aria-live="polite"></p>'
			. '</div>';
	}
	return $out . '</section>'
		. '<a class="about-close" href="' . ( $open ? esc_url( home_url( '/' ) ) : '#' ) . '" data-panel-close="about">Close</a>'
		. '<button type="button" class="about-cue" data-about-cue aria-label="Scroll down"><svg viewBox="0 0 28 16" aria-hidden="true" focusable="false">'
		. '<path d="M1.5 1.5 L14 13 L26.5 1.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" /></svg></button>'
		. ( count( $a['images'] ) > 1
			? '<button type="button" class="about-viewer-step is-prev" data-about-step="-1" aria-label="Previous photograph">'
				. cv_step_chevron( -1 ) . '</button>'
				. '<button type="button" class="about-viewer-step is-next" data-about-step="1" aria-label="Next photograph">'
				. cv_step_chevron( 1 ) . '</button>'
			: '' );
}

/** An entry of About's record as a link to its row in the Exhibitions list (client/locate.ts). */
function cv_located( string $inner, string $row ): string {
	return '' === $row
		? $inner
		: '<a class="about-go hrow" href="' . esc_url( home_url( '/exhibitions/' ) ) . '#' . esc_attr( $row ) . '" data-locate="' . esc_attr( $row ) . '">' . $inner . '</a>';
}

/** The anchor of a row of the Exhibitions list that has no entry of its own: `rowId` in src/content/exhibitions-list.ts. */
function cv_row_id( string $title, ?int $year = null ): string {
	$plain = strtolower( remove_accents( $title . ' ' . ( $year ?: '' ) ) );
	return 'row-' . trim( (string) preg_replace( '/[^a-z0-9]+/', '-', $plain ), '-' );
}

/** The rows the Exhibitions list gives the private collections. */
function cv_collection_rows(): array {
	return array_map( fn( array $c ) => cv_row_id( $c['name'] ), cv_about()['collections'] );
}

/**
 * The contact footer, after the designer's Figma footer: who to write to and
 * where to follow her, then the copyright line and the credit — `siteFoot` in
 * src/components/layout.ts.
 */
function cv_site_foot( string $class = '' ): string {
	$a      = cv_about();
	$emails = $a['card']['emails'];
	$lines  = [];
	foreach ( [ 'Artwork Inquiries', "Other\u{2019}s" ] as $i => $label ) {
		if ( ! empty( $emails[ $i ] ) ) {
			$lines[] = $label . ': <a href="mailto:' . esc_attr( $emails[ $i ] ) . '">' . esc_html( $emails[ $i ] ) . '</a>';
		}
	}
	$instagram = cv_instagram();
	if ( $instagram ) {
		$lines[] = 'Instagram: <a href="' . esc_url( $instagram['url'] ) . '" target="_blank" rel="noopener">' . esc_html( $instagram['handle'] ) . '</a>';
	}
	return '<footer class="site-foot' . ( '' !== $class ? ' ' . esc_attr( $class ) : '' ) . '">'
		. ( $lines ? '<p>' . implode( '<br />', $lines ) . '</p>' : '' )
		. '<p><b>' . esc_html( $a['card']['name'] ) . '</b> ' . esc_html( $a['copyright'] ) . '<br />Web design by <a class="foot-credit hrow" href="https://frankllonch.com" target="_blank" rel="noopener">Frank Llonch</a> &amp; <b>Laia Puig</b></p>'
		// The privacy notice, small, last: the page set under Settings → Privacy.
		. ( '' !== get_privacy_policy_url() ? '<p class="foot-small"><a href="' . esc_url( get_privacy_policy_url() ) . '">Privacy</a></p>' : '' )
		. '</footer>';
}

/** Her Instagram, from Settings → Site texts: the address, and the handle read off it. */
function cv_instagram(): ?array {
	$url = trim( (string) cv_option( 'cv_instagram', 'https://www.instagram.com/claudiavalsells/' ) );
	if ( ! preg_match( '#^https?://[^/]+/([^/?\#]+)#', $url, $m ) ) {
		return null;
	}
	return [ 'url' => $url, 'handle' => '@' . $m[1] ];
}

/**
 * How wide a photograph stands in the reel, for its `sizes`: 210 frame pixels
 * tall, so 10.94vw of height above 1097px wide and 7.5rem below it, times its
 * own proportion.
 */
function cv_about_reel_sizes( int $id ): string {
	$d     = cv_image_data( $id );
	$ratio = $d && $d['height'] ? $d['width'] / $d['height'] : 1;
	return sprintf( '(max-width: 1097px) %dpx, %svw', (int) round( 120 * $ratio ), number_format( 10.9375 * $ratio, 1, '.', '' ) );
}

function cv_about_show_list( array $shows ): string {
	$out = '<ul class="about-show-list">';
	foreach ( $shows as $show ) {
		// A line between the parts, as the static page has, for the quote-mark pass.
		$inner = '<span class="about-show-when">' . esc_html( $show['when'] ) . "</span>\n"
			. '<span class="about-show-title">' . esc_html( $show['title'] ) . "</span>\n";
		foreach ( $show['lines'] as $line ) {
			$inner .= '<span class="about-show-line">' . esc_html( $line ) . "</span>\n";
		}
		foreach ( $show['places'] ?? [] as $place ) {
			$inner .= '<span class="about-show-place">' . esc_html( $place ) . "</span>\n";
		}
		$out .= '<li class="about-show">' . cv_located( $inner, (string) ( $show['row'] ?? '' ) ) . '</li>';
	}
	return $out . '</ul>';
}

/**
 * How many of a two-column list stand in its first column: filled until it is
 * level with the longest of the other columns, and never fewer than would leave
 * the second the taller.
 */
function cv_about_first_column( array $shows, array $others ): int {
	$entry = function ( array $s ): float {
		$parts = array_merge( [ $s['when'], $s['title'] ], $s['lines'] ?? [], $s['places'] ?? [] );
		$h     = 0.0;
		foreach ( array_values( $parts ) as $i => $part ) {
			$h += ( $i ? 22.75 : 20 ) + substr_count( (string) $part, "\n" ) * 20;
		}
		return $h;
	};
	$column = function ( array $list ) use ( $entry ): float {
		$h = 0.0;
		foreach ( array_values( $list ) as $i => $s ) {
			$h += $entry( $s ) + ( $i ? 65.5 : 0 );
		}
		return $h;
	};
	$level = 0.0;
	foreach ( $others as $list ) {
		$level = max( $level, $column( $list ) );
	}
	$height = 0.0;
	$shows  = array_values( $shows );
	foreach ( $shows as $i => $s ) {
		$height += $entry( $s ) + ( $i ? 65.5 : 0 );
		if ( $height >= $level && $height >= $column( array_slice( $shows, $i + 1 ) ) ) {
			return $i + 1;
		}
	}
	return count( $shows );
}

function cv_lightbox(): string {
	return '<div class="lightbox" data-lightbox data-available-label="Available" hidden>'
		. '<div class="lightbox-veil" data-lightbox-veil></div>'
		. '<button type="button" class="lightbox-close" data-lightbox-close>Close</button>'
		. '<button type="button" class="lightbox-nav lightbox-prev" data-lightbox-prev aria-label="Previous">←</button>'
		. '<div class="lightbox-plate" data-lightbox-plate></div>'
		. '<div class="lightbox-caption"><h2 class="lightbox-title" data-lightbox-title></h2>'
		. '<p class="lightbox-meta" data-lightbox-meta></p>'
		. '<p class="lightbox-count" data-lightbox-count data-template="{n} of {total}"></p></div>'
		. '<button type="button" class="lightbox-nav lightbox-next" data-lightbox-next aria-label="Next">→</button>'
		. '</div>';
}

/**
 * The start page's chevron on its side, for every viewer's Previous and Next:
 * the cue's drawing, size and weight (components/scroll-cue.ts, stepChevron).
 */
function cv_step_chevron( int $by ): string {
	$d = $by < 0 ? 'M14.5 1.5 L3 14 L14.5 26.5' : 'M1.5 1.5 L13 14 L1.5 26.5';
	return '<svg class="step-chevron" viewBox="0 0 16 28" aria-hidden="true" focusable="false"><path d="' . $d . '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg>';
}

/** The hint that there is more below, on the pages that open on a full screen of something. */
function cv_scroll_cue( string $mode ): string {
	return '<button type="button" class="scroll-cue scroll-cue-' . esc_attr( $mode ) . '" data-scroll-cue aria-label="Scroll down">'
		. '<svg viewBox="0 0 28 16" aria-hidden="true" focusable="false"><path d="M1.5 1.5 L14 13 L26.5 1.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" /></svg>'
		. '</button>';
}
