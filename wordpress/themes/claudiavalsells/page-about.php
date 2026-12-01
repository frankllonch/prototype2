<?php
/** About at its own address: the overlay served open over the start page. */
cv_page( [
	'title'       => 'About',
	'description' => 'Claudia Valsells — an artist specialised in colour: biography, exhibitions and collections.',
	'path'        => '/',
	'bodyClass'   => 'has-film',
	'foot'        => false,
	'open'        => 'about',
	'root'        => home_url( '/' ),
] );
get_header();
echo cv_start_page();
get_footer();
