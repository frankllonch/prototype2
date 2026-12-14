<?php
/** The two indexes — src/components/exhibitions.ts and src/components/commissioned.ts. */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The sheet's four groups, in its order: the key a row is filed under, and the
 * name over it — SHOW_GROUPS in src/content/exhibitions-list.ts.
 */
const CV_SHOW_GROUPS = [
	'solo'       => 'Solo shows',
	'group'      => 'Group shows',
	'fair'       => 'Art fairs',
	'collection' => 'Private collections',
];

/**
 * The opening phrase of a location: the kind of show, its comma if it has one,
 * and an "at" if one follows (KIND).
 */
const CV_SHOW_KIND = '/^\s*((?:solo|solow|group)\s*(?:show|exhibition)s?\b,?)[\s,]*(at\s+)?/iu';

/** The place a show was, with the kind of show taken off the front — placeOf(). */
function cv_show_place( string $venue ): string {
	return (string) preg_replace( '/^\s+|\s+$/u', '', (string) preg_replace( CV_SHOW_KIND, '', $venue ) );
}

/** What cv_show_place() takes off, for the phone, which shows it — kindOf(). */
function cv_show_kind( string $venue ): ?array {
	return preg_match( CV_SHOW_KIND, $venue, $lead ) ? [ 'kind' => $lead[1], 'at' => ! empty( $lead[2] ) ] : null;
}

/**
 * `$shows`: exhibitions as cv_exhibition() reads them, in their listed order;
 * `$shared`: the commissioned projects some rows open, by slug.
 */
function cv_exhibition_list( array $shows, array $collections = [], array $shared = [] ): string {
	$rows = [];
	foreach ( $shows as $s ) {
		$kind       = $s['kindKey'] ?? '';
		$s['group'] = isset( CV_SHOW_GROUPS[ $kind ] ) && 'collection' !== $kind ? $kind : array_key_first( CV_SHOW_GROUPS );
		$rows[]     = $s;
	}
	// A collection states no year, has no page behind it and no photograph.
	foreach ( $collections as $c ) {
		$rows[] = [ 'group' => 'collection', 'title' => $c['name'], 'venue' => $c['place'] ?? '', 'row' => cv_row_id( $c['name'] ) ];
	}

	$out = '<div class="xlist exh-list"><h2 class="sr-only">Exhibitions</h2>';
	// The four kinds named at the top, each a way straight down to its group (client/jump.ts).
	$id   = fn( string $name ): string => (string) preg_replace( '/[^a-z]+/', '-', strtolower( $name ) );
	$out .= '<nav class="exh-jump" aria-label="Exhibitions by kind">';
	foreach ( CV_SHOW_GROUPS as $group => $name ) {
		if ( array_filter( $rows, fn( $row ) => $row['group'] === $group ) ) {
			$out .= '<a class="hrow" href="#' . esc_attr( $id( $name ) ) . '" data-jump>' . esc_html( $name ) . '</a>';
		}
	}
	$out .= '</nav>';
	foreach ( CV_SHOW_GROUPS as $group => $name ) {
		$mine = array_filter( $rows, fn( $row ) => $row['group'] === $group );
		if ( ! $mine ) {
			continue;
		}
		$out .= '<section class="xgroup" id="' . esc_attr( $id( $name ) ) . '" data-group="' . esc_attr( $name ) . '">'
			. '<h2 class="xgroup-name">' . esc_html( $name ) . '</h2>'
			. '<div class="xrows">';
		foreach ( $mine as $row ) {
			$out .= cv_exhibition_row( $row, $shared[ $row['commission'] ?? '' ] ?? null );
		}
		$out .= '</div></section>';
	}
	return $out . '</div>';
}

/**
 * A row: the show's name, what kind it was and where, and the year at the
 * margin. `$project`: the commissioned project whose sheet the row opens.
 */
function cv_exhibition_row( array $s, ?array $project = null ): string {
	$venue = (string) ( $s['venue'] ?? '' );
	$place = cv_show_place( $venue );
	$lead  = cv_show_kind( $venue );
	$note  = (string) ( $s['note'] ?? '' );
	// The row's photograph is the first of the reel its sheet shows.
	$cover = (int) ( ( $project ?: $s )['images'][0]['id'] ?? 0 );

	// A line between the parts, as the static page has: the quote-mark pass reads a title that
	// opens on a mark by the white space before it.
	$inner = "<span class=\"exh-name\">\n" . '<span class="exh-title">' . esc_html( $s['title'] ) . "</span>\n"
		. ( '' !== $note ? '<span class="exh-note">' . esc_html( $note ) . "</span>\n" : '' )
		. ( $lead ? '<span class="exh-kind">' . esc_html( $lead['kind'] ) . "</span>\n" : '' )
		. ( '' !== $place ? '<span class="exh-venue">' . ( $lead && $lead['at'] ? '<span class="exh-at">at </span>' : '' ) . esc_html( $place ) . "</span>\n" : '' )
		. "</span>\n"
		. '<span class="exh-plate" aria-hidden="true">'
		. ( $cover ? cv_image( $cover, '(max-width: 899px) 30vw, 13vw', [ 'alt' => '' ] ) : '' )
		. "</span>\n"
		. '<span class="exh-year">'
		. ( ! empty( $s['year'] ) ? '<span>' . (int) $s['year'] . '</span>' : '' )
		. ( ! empty( $s['yearEnd'] ) ? '<span>' . (int) $s['yearEnd'] . '</span>' : '' )
		. "</span>\n";

	// Only a show with a page behind it is a link; the rest are plain rows that still answer to
	// the pointer, so the list reads as one thing.
	$id = ' id="' . esc_attr( $s['row'] ) . '"';
	if ( $project ) {
		return '<a class="xrow hrow"' . $id . ' href="' . esc_url( $project['url'] ) . '" data-panel-open="' . esc_attr( "commissioned-{$project['slug']}" ) . '">' . $inner . '</a>';
	}
	return ! empty( $s['hasPage'] )
		? '<a class="xrow hrow"' . $id . ' href="' . esc_url( $s['url'] ) . '" data-panel-open="' . esc_attr( "exhibition-{$s['slug']}" ) . '">' . $inner . '</a>'
		: '<div class="xrow hrow"' . $id . '>' . $inner . '</div>';
}

/**
 * Where the phone sheet turns a project's name onto its second line by hand, as
 * the words it comes after, by the project's slug — BREAK_AFTER in
 * src/content/groups.ts.
 */
function cv_index_breaks(): array {
	static $breaks = null;
	if ( null === $breaks ) {
		$breaks = json_decode( (string) @file_get_contents( CV_THEME_DIR . '/assets/index-breaks.json' ), true );
		$breaks = is_array( $breaks ) ? $breaks : [];
	}
	return $breaks;
}

/**
 * A project's name, escaped, with the one designed break offered where it is
 * recorded — title() in src/components/commissioned.ts, with breakOf()'s
 * guard: only while the name still opens with those words and goes on.
 */
function cv_index_title( string $slug, string $title ): string {
	$lead = cv_index_breaks()[ $slug ] ?? '';
	if ( ! is_string( $lead ) || '' === $lead || ! str_starts_with( $title, "$lead " ) || strlen( $title ) <= strlen( $lead ) + 1 ) {
		return esc_html( $title );
	}
	return esc_html( $lead ) . ' <br class="xrow-br">' . esc_html( substr( $title, strlen( $lead ) + 1 ) );
}

/** `$groups`: [{name, items: [project arrays]}]. */
function cv_commissioned_list( array $groups ): string {
	$out = '<div class="xlist com-list">';
	// The kinds named at the top, each a way straight down to its group (client/jump.ts).
	$id = fn( string $name ): string => 'kind-' . preg_replace( '/[^a-z]+/', '-', strtolower( $name ) );
	if ( count( $groups ) > 1 ) {
		$out .= '<nav class="exh-jump" aria-label="Commissioned by kind">';
		foreach ( $groups as $group ) {
			$out .= '<a class="hrow" href="#' . esc_attr( $id( $group['name'] ) ) . '" data-jump>' . esc_html( $group['name'] ) . '</a>';
		}
		$out .= '</nav>';
	}
	foreach ( $groups as $group ) {
		$out .= '<section class="xgroup" id="' . esc_attr( $id( $group['name'] ) ) . '"><h2 class="xgroup-name">' . esc_html( $group['name'] ) . '</h2><div class="xrows">';
		foreach ( $group['items'] as $item ) {
			// The first photograph of the project's reel, never one set apart.
			$cover = (int) ( $item['images'][0]['id'] ?? 0 );
			$out  .= '<a class="xrow hrow" href="' . esc_url( $item['url'] ) . '" data-panel-open="' . esc_attr( "commissioned-{$item['slug']}" ) . '">'
				. "\n" . '<span class="xrow-title">' . cv_index_title( $item['slug'], $item['title'] ) . "</span>\n"
				. '<span class="exh-plate" aria-hidden="true">'
				. ( $cover ? cv_image( $cover, '(max-width: 899px) 30vw, 13vw', [ 'alt' => '' ] ) : '' )
				. "</span>\n"
				. '<span class="xrow-when">' . esc_html( $item['when'] ) . "</span>\n"
				. '</a>';
		}
		$out .= '</div></section>';
	}
	return $out . '</div>';
}
