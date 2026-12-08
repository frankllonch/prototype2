<?php
/** The Colour Chart and its order form — src/components/colour-chart.ts. */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** The page's title, semibold 45 in capitals. */
const CV_CHART_TITLE = 'Artist colour chart for architects and designers';

/**
 * A section's blocks dealt into three columns, left to right and then down
 * again, as the sheet deals them — `columns` in colour-chart.ts.
 */
function cv_chart_columns( array $section ): string {
	$out = '<section class="chart-section"><h2 class="chart-section-title chart-in">' . esc_html( $section['title'] ) . '</h2><div class="chart-cols">';
	for ( $c = 0; $c < 3; $c++ ) {
		$out .= '<div class="chart-col">';
		foreach ( $section['blocks'] as $n => $block ) {
			if ( $n % 3 === $c ) {
				$out .= '<p class="chart-in" style="--n:' . $n . '">' . $block . '</p>';
			}
		}
		$out .= '</div>';
	}
	return $out . '</div></section>';
}

/**
 * The photographs of the chart in use, in a reel between the statement and Order
 * yours: About's reel, carried along by the scroll — `chartReel` in colour-chart.ts.
 */
function cv_chart_reel( array $images ): string {
	$n   = count( $images );
	$out = '<div class="chart-reel about-reel" data-about-reel data-chart-reel><div class="about-reel-track" data-about-track>';
	foreach ( $images as $i => $image ) {
		$out .= '<a class="about-reel-item" href="#chart-photographs" data-panel-open="chart-photographs" data-chart-photo="' . $i . '" aria-label="Photograph ' . ( $i + 1 ) . ' of ' . $n . '">'
			. cv_image( $image['id'], cv_about_reel_sizes( $image['id'] ) )
			. '</a>';
	}
	$out .= '</div>';
	if ( $n > 1 ) {
		$out .= '<button type="button" class="about-reel-step is-prev" data-about-reel-step="-1" aria-label="Earlier photographs" hidden>' . cv_step_chevron( -1 ) . '</button>'
			. '<button type="button" class="about-reel-step is-next" data-about-reel-step="1" aria-label="More photographs" hidden>' . cv_step_chevron( 1 ) . '</button>';
	}
	return $out . '</div>';
}

/** The page — `colourChart` in colour-chart.ts. */
function cv_colour_chart( array $chart ): string {
	// The opening: the title and the statement, with the photographs under it, which the scroll
	// carries round.
	$out = '<div class="chart" data-chart><div class="chart-page">'
		. '<div class="chart-hold"><div class="chart-held">'
		. '<div class="chart-opening"><div class="chart-stage"><div class="chart-statement">'
		. '<h1 class="chart-title">' . esc_html( CV_CHART_TITLE ) . '</h1>';
	foreach ( $chart['statement'] as $paragraph ) {
		$out .= '<p>' . $paragraph . '</p>';
	}
	$out .= '</div></div></div>'
		. ( $chart['photographs'] ? cv_chart_reel( $chart['photographs'] ) : '' )
		. '</div></div>'
		// An anchor to a real section further down the document: with scripting the click opens the
		// form over the page; without it the same href walks to it.
		. '<a class="chart-order hrow" href="#inquiries" data-inquiries-open> Order yours '
		. '<svg class="chart-arrow" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.4 9.6 9.4 2.6M4.3 2.6h5.1v5.1" fill="none" stroke="currentColor" stroke-width="1.2" /></svg> '
		. '<svg class="chart-arrow-phone" viewBox="0 0 22.5 22" aria-hidden="true" focusable="false"><path d="M1.5 1.5H21V22M1.2 20.97 20.6 1.57" fill="none" stroke="currentColor" stroke-width="3" /></svg> '
		. '</a>';
	if ( '' !== $chart['price'] ) {
		$out .= '<p class="chart-price">Cost: <b>' . esc_html( $chart['price'] ) . '</b></p>';
	}
	$out .= implode( '', array_map( 'cv_chart_columns', $chart['sections'] ) );
	// Her thanks: the photographs are in the reel under the statement, and the line only answers
	// the pointer in a colour, as the index rows do.
	return $out . '<p class="chart-thanks chart-in"><span class="hrow">Thanks to everyone!</span></p></div></div>';
}

/**
 * The photographs of the chart in use, as a panel over the page —
 * `chartPhotographs` in colour-chart.ts.
 */
function cv_chart_photographs( array $chart ): string {
	if ( ! $chart['photographs'] ) {
		return '';
	}
	$plates = cv_plates( [ 'title' => 'Thanks to everyone!' ], $chart['photographs'] );
	return '<div class="panels"><article class="panel" id="chart-photographs" data-panel>'
		. '<a class="panel-close" href="#" data-panel-close>Close</a>'
		. $plates
		. '</article></div>';
}

/** The order form, over the page: the chart's own, or the gallery's on Artwork. */
function cv_inquiries( string $desk = 'chart' ): string {
	$field = fn( string $id, string $label, string $input ) =>
		'<div class="inq-field inq-' . $id . '"><label class="inq-label" for="inq-' . $id . '">' . esc_html( $label ) . '</label>' . $input . '</div>';
	$action = function_exists( 'cvc_inquiries_endpoint' ) ? cvc_inquiries_endpoint() : '';

	return '<section class="inq" id="inquiries" data-inquiries aria-labelledby="inq-title">'
		. '<a class="inq-close" href="#" data-inquiries-close>Close</a>'
		. '<form class="inq-form" method="post" action="' . esc_url( $action ) . '" data-inquiries-form novalidate>'
		. '<h2 class="inq-title" id="inq-title">Inquiries</h2>'
		. $field( 'name', 'Contact name:', '<input class="inq-input" id="inq-name" name="name" type="text" required maxlength="120" autocomplete="name" enterkeyhint="next" />' )
		. $field( 'country', 'Country:', '<input class="inq-input" id="inq-country" name="country" type="text" maxlength="80" autocomplete="country-name" enterkeyhint="next" />' )
		. $field( 'email', 'Your email:', '<input class="inq-input" id="inq-email" name="email" type="email" required maxlength="160" autocomplete="email" spellcheck="false" enterkeyhint="next" />' )
		. $field( 'subject', 'Subject:', '<input class="inq-input" id="inq-subject" name="subject" type="text" maxlength="160" enterkeyhint="next" />' )
		. $field( 'message', 'Your message:', '<textarea class="inq-input inq-area" id="inq-message" name="message" required maxlength="4000" rows="1"></textarea>' )
		. '<div class="inq-trap" aria-hidden="true"><label for="inq-leave-blank">Leave this empty</label><input id="inq-leave-blank" name="leave_blank" type="text" tabindex="-1" autocomplete="off" /></div>'
		. '<input type="hidden" name="started" value="" data-inquiries-started />'
		. '<input type="hidden" name="desk" value="' . esc_attr( $desk ) . '" />'
		. '<div class="inq-check" data-inquiries-check></div>'
		. '<div class="inq-send"><p class="inq-status" data-inquiries-status role="status" aria-live="polite"></p>'
		. '<button type="submit" class="inq-button" data-inquiries-submit>Send</button></div>'
		. cv_inquiries_privacy()
		. '</form></section>';
}

/**
 * One line under the form, linking the privacy notice: the form takes a name and
 * an email address, and data-protection law asks for a notice wherever that
 * happens.
 */
function cv_inquiries_privacy(): string {
	$url = get_privacy_policy_url();
	if ( '' === $url ) {
		return '';
	}
	return '<p class="inq-privacy">Your message goes to Claudia Valsells to answer your inquiry, and is not kept on this site. <a href="' . esc_url( $url ) . '">Privacy notice</a></p>';
}
