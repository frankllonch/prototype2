<?php
/** The first thing the site shows: the film, with the bar across its middle. */
cv_page( [
	'title'       => get_bloginfo( 'name' ),
	'description' => (string) cv_option( 'cv_tagline' ),
	'path'        => '/',
	'bodyClass'   => 'has-film',
	'foot'        => false,
] );
get_header();
echo cv_start_page();
get_footer();
