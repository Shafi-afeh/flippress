<?php

// Cross-Origin Resource Sharing (CORS) for the standalone frontend.
// Origins come from FRONTEND_URLS in .env (comma-separated), so local and
// production frontends are both managed from the environment file.
return [

    'paths' => ['api/*', 'sanctum/csrf-cookie', 'storage/*'],

    'allowed_methods' => ['*'],

    'allowed_origins' => array_values(array_filter(array_map(
        'trim',
        explode(',', env('FRONTEND_URLS', 'http://127.0.0.1:5600,http://localhost:5600'))
    ))),

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => false,

];
