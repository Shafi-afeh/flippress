<?php

namespace App\Http\Controllers;

use App\Http\Resources\PostResource;
use App\Models\Post;
use Illuminate\Http\Request;

/**
 * Public read side of the CMS — only published posts are visible here.
 */
class PostController extends Controller
{
    public function index(Request $request)
    {
        $query = Post::query()
            ->published()
            ->with(['author', 'category'])
            ->withCount('comments');

        if ($request->filled('category')) {
            $query->whereHas('category', fn ($q) => $q->where('slug', $request->string('category')));
        }

        if ($request->filled('search')) {
            $query->search($request->string('search')->toString());
        }

        return PostResource::collection(
            $query->latest('published_at')->latest('id')->paginate(9)
        );
    }

    // Route model binding by slug: /api/posts/my-first-post
    public function show(Post $post): PostResource|\Illuminate\Http\JsonResponse
    {
        if ($post->status !== Post::STATUS_PUBLISHED) {
            return response()->json(['message' => 'Post not found.'], 404);
        }

        // Cap the embedded comments so a hot thread can't bloat the payload —
        // comments_count still reports the true total.
        return new PostResource(
            $post->load([
                'author', 'category',
                'comments' => fn ($q) => $q->with('author')->latest()->limit(50),
            ])->loadCount('comments')
        );
    }
}
