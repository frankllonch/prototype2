<?php
/** Exhibitions: a list rather than a gallery, in the sheet's four groups. */
$cv_open  = $args['open'] ?? '';
$cv_title = $args['title'] ?? 'Exhibitions';
$cv_desc  = $args['description'] ?? 'Exhibitions and art fairs of the painter Claudia Valsells, 2000 to today.';

$cv_shows  = array_map( 'cv_exhibition', function_exists( 'cvc_exhibitions' ) ? cvc_exhibitions() : [] );
$cv_panels = array_values( array_filter( $cv_shows, fn( $s ) => $s['hasPage'] ) );

// The show at its own address joins the panels when the list does not carry it — a draft
// being previewed, say — and a panel that is not on the page is not opened: a veil locked
// over nothing would be the whole page.
if ( ! empty( $args['show'] ) && $args['show']['hasPage'] && ! in_array( $args['show']['id'], array_column( $cv_panels, 'id' ), true ) ) {
	$cv_panels[] = $args['show'];
}
if ( $cv_open && ! in_array( $cv_open, array_map( fn( $s ) => "exhibition-{$s['slug']}", $cv_panels ), true ) ) {
	$cv_open = '';
}
// Where a served panel closes to: the bar's address once the script closes it, and its Close
// link's for a reader without scripting.
$cv_root = $cv_open ? home_url( '/exhibitions/' ) : '';

// A show that was also a commission opens the commissioned work's own sheet, the same one the
// Commissioned page opens.
$cv_shared = [];
foreach ( $cv_shows as $cv_show ) {
	$cv_project = $cv_show['commission'] ? get_page_by_path( $cv_show['commission'], OBJECT, 'commissioned' ) : null;
	if ( $cv_project && 'publish' === $cv_project->post_status ) {
		$cv_shared[ $cv_show['commission'] ] = cv_project( $cv_project );
	}
}

cv_page( [
	'title'       => $cv_title,
	'description' => $cv_desc,
	'path'        => '/exhibitions/',
	'overlays'    => cv_panels( 'exhibition', $cv_panels, $cv_open, $cv_root, implode( '', array_map( fn( $p ) => cv_panel( 'commissioned', $p ), $cv_shared ) ) ),
	'open'        => $cv_open,
	'root'        => $cv_root,
] );
get_header();
echo '<h1 class="sr-only">Exhibitions</h1>';
// The private collections close the list.
echo cv_exhibition_list( $cv_shows, cv_about()['collections'], $cv_shared );
get_footer();
