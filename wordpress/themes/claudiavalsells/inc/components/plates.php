<?php
/** The second sheet — src/components/plates.ts. */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** "From May to June 2025", "July 2026", "2018" — as the sheets write a show's dates. */
function cv_show_when( array $show ): string {
	$from = $show['from'] ?? '';
	$to   = $show['to'] ?? '';
	$run  = $from && $to ? "From $from to $to" : $from;
	return trim( $run . ' ' . ( $show['year'] ? (string) $show['year'] : '' ) );
}

/** `$head`: title (a line break where the sheet sets one), lines, when, note; `$images`: [{id}]. */
function cv_plates( array $head, array $images ): string {
	$lines = array_values( array_filter( $head['lines'] ?? [], fn( $l ) => '' !== trim( $l ) ) );
	$when  = (string) ( $head['when'] ?? '' );
	$note  = (string) ( $head['note'] ?? '' );
	$out   = '<div class="plates" data-reader>'
		. '<header class="plates-head">'
		. '<h2 class="sheet-title">' . implode( '<br />', array_map( 'esc_html', explode( "\n", $head['title'] ) ) ) . '</h2>'
		. ( $lines ? '<p class="sheet-lines">' . implode( '<br />', array_map( 'esc_html', $lines ) ) . '</p>' : '' )
		. ( '' !== $when ? '<p class="sheet-when">' . esc_html( $when ) . '</p>' : '' )
		. ( '' !== $note ? '<p class="plates-note">' . esc_html( $note ) . '</p>' : '' )
		. '</header>'
		. '<div class="plates-stage" data-figures><div class="plates-frame">';
	foreach ( $images as $i => $image ) {
		$out .= '<figure class="reader-figure plates-figure' . ( cv_sheet_wide( $image['id'] ) ? ' is-wide' : '' ) . ( 0 === $i ? ' is-current' : '' ) . '">'
			. cv_image( $image['id'], '(max-width: 899px) 92vw, 57vw', [ 'priority' => 0 === $i ] )
			. '</figure>';
	}
	$out .= '</div></div>';
	if ( count( $images ) > 1 ) {
		$out .= '<button type="button" class="plates-step plates-prev" data-figure-step="-1" aria-label="Previous photograph">' . cv_step_chevron( -1 ) . '</button>'
			. '<button type="button" class="plates-step plates-next" data-figure-step="1" aria-label="Next photograph">' . cv_step_chevron( 1 ) . '</button>'
			. '<p class="sr-only" data-figure-count data-template="Photograph {n} of {total}" aria-live="polite"></p>';
	}
	return $out . '</div>';
}

/**
 * An exhibition's detail, on whichever of the designer's two sheets it takes:
 * the reading sheet when it has a text, the plates when it is only pictures.
 * `$show`: an exhibition as cv_exhibition() reads it.
 */
function cv_exhibition_body( array $show ): string {
	$title = $show['heading'] ?: $show['title'];
	$place = cv_show_place( $show['venue'] );
	$lines = $show['lines'] ?: ( '' !== $place ? [ $place ] : [] );
	$when  = $show['pageWhen'] ?: cv_show_when( $show );

	// Nothing at all to read, as the static site decides it: a text that is only an embed — a
	// film of the opening — still opens on the reading sheet.
	if ( '' === trim( $show['text'] ) ) {
		return cv_plates( [ 'title' => $title, 'lines' => $lines, 'when' => $when, 'note' => $show['note'] ], $show['images'] );
	}
	// What's Color sheets end on a link to that edition's answers.
	$answers = $show['answers']
		? '<p class="sheet-answers"><a href="' . esc_url( home_url( '/whats-color/' . strtolower( $show['answers'] ) . '/' ) ) . '">See answers What’s Color ' . esc_html( $show['answers'] ) . '</a></p>'
		: '';
	return cv_sheet_body( [
		'title'   => str_replace( "\n", ' ', $title ),
		'lines'   => $lines,
		'when'    => $when,
		'text'    => $show['text'] . $answers,
		'images'  => $show['images'],
		'kind'    => 'show',
		'artists' => $show['artists'],
	] );
}
