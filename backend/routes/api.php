<?php

use App\Http\Controllers\AdminPostController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CategoryController;
use App\Http\Controllers\CommentController;
use App\Http\Controllers\PostController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Authentication (JWT)
|--------------------------------------------------------------------------
| register + login are public; me + logout require a Bearer token.
*/
Route::post('auth/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:5,1');

Route::middleware('auth:api')->group(function () {
    Route::get('me', [AuthController::class, 'me']);
    Route::get('auth/me', [AuthController::class, 'me']);
    Route::post('auth/logout', [AuthController::class, 'logout']);
});

/*
|--------------------------------------------------------------------------
| Public site — published posts only (no token required)
|--------------------------------------------------------------------------
*/
Route::get('posts', [PostController::class, 'index']);
Route::get('posts/{post:slug}', [PostController::class, 'show']);
Route::get('categories', [CategoryController::class, 'index']);

/*
|--------------------------------------------------------------------------
| Members — any logged-in user can comment; authors/admins can delete
|--------------------------------------------------------------------------
*/
Route::middleware('auth:api')->group(function () {
    Route::post('posts/{post}/comments', [CommentController::class, 'store'])->middleware('throttle:20,1');
    Route::delete('comments/{comment}', [CommentController::class, 'destroy']);
});

/*
|--------------------------------------------------------------------------
| Admin CMS panel — JWT + role:admin
|--------------------------------------------------------------------------
| Admin manages ALL posts (list includes drafts); bound by numeric id.
*/
Route::middleware(['auth:api', 'role:admin'])->prefix('admin')->group(function () {
    Route::get('stats', [AdminPostController::class, 'stats']);
    Route::apiResource('posts', AdminPostController::class)
        ->parameters(['posts' => 'post'])
        ->names('admin.posts');
});
