<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreCommentRequest;
use App\Http\Resources\CommentResource;
use App\Models\Comment;
use App\Models\Post;
use App\Models\User;
use Illuminate\Http\JsonResponse;

/**
 * Comments need a login (any role). Deleting is allowed for the comment's
 * author or for admins — the role-based rule mirrors WordPress moderation.
 */
class CommentController extends Controller
{
    public function store(StoreCommentRequest $request, Post $post): JsonResponse
    {
        if ($post->status !== Post::STATUS_PUBLISHED) {
            return response()->json(['message' => 'Post not found.'], 404);
        }

        $comment = $post->comments()->create([
            'user_id' => auth('api')->id(),
            'body' => $request->validated('body'),
        ]);

        return response()->json([
            'message' => 'Comment posted.',
            'data' => new CommentResource($comment->load('author')),
        ], 201);
    }

    public function destroy(Comment $comment): JsonResponse
    {
        $user = auth('api')->user();
        $isOwner = (int) $comment->user_id === (int) $user->id;
        $isAdmin = $user->role === User::ROLE_ADMIN;

        if (! $isOwner && ! $isAdmin) {
            return response()->json([
                'message' => 'Forbidden. You can only delete your own comments.',
            ], 403);
        }

        $comment->delete();

        return response()->json(['message' => 'Comment deleted.']);
    }
}
