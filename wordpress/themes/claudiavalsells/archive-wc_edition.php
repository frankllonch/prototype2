<?php
/** What's Color?: the note, everyone who has answered by edition, and the three editions' writing. */
cv_page( [
	'title'       => 'What’s Color?',
	'description' => 'What’s Color? — Claudia Valsells assigns a colour to people she admires and asks them what colour means to them.',
	'path'        => '/whats-color/',
	'cue'         => 'ink',
] );
get_header();
echo '<h1 class="sr-only">What’s Color?</h1>' . cv_wc_opening( cv_editions() );
get_footer();
