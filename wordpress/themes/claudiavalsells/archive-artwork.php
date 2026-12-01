<?php
/** The gallery. */
$cv_items = array_values( array_filter( array_map( 'cv_work_item', cv_works() ), fn( $i ) => $i['image'] ) );

cv_page( [
	'title'       => 'Artwork',
	'description' => (string) cv_option( 'cv_tagline' ),
	'path'        => '/artwork/',
	// Years, Inquiries (the gallery form) and the grid's controls in one row along the foot.
	'rail'        => '<div class="side-row">' . cv_year_rail( cv_years() ) . cv_side_inquiries() . cv_grid_controls( [], true ) . '</div>',
	'overlays'    => cv_inquiries( 'gallery' ),
	// The pile fills the screen and does not read as the top of a document.
	'cue'         => 'ink',
] );
get_header();
?>
<h1 class="sr-only"><?php echo esc_html( get_bloginfo( 'name' ) ); ?> — Artwork</h1>
<div class="hero" data-hero aria-hidden="true"></div>
<?php
// Tiles go to the painting's own page rather than opening over the gallery: the page carries
// the caption, the lean and the way through the collection.
echo cv_grid( [ 'items' => $cv_items, 'stack' => true, 'toScale' => true ] );
get_footer();
