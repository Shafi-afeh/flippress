<?php

namespace App\Services;

use App\Http\Requests\StorePostRequest;
use App\Models\Post;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

/**
 * Shared persistence and public-disk cover lifecycle handling for posts.
 * Stores covers on the 'public' disk under covers/ and cleans up replaced
 * or deleted files so orphaned uploads never pile up.
 */
class PostCoverService
{
    public function create(StorePostRequest $request, int $authorId): Post
    {
        $data = $request->safe()->except(['cover', 'cover_remove']);
        $data['user_id'] = $authorId;
        $data['slug'] = Post::uniqueSlug($data['title']);
        $this->applyStatus($data);

        $storedPath = null;
        if ($request->hasFile('cover')) {
            $storedPath = $request->file('cover')->store('covers', 'public');
            $data['cover_path'] = $storedPath;
        }

        // uniqueSlug() is check-then-insert — under a concurrent create the
        // slug unique index can still fire. Retry once with a fresh slug.
        try {
            $post = Post::create($data);
        } catch (QueryException $exception) {
            if (! $this->isSlugCollision($exception)) {
                if ($storedPath) {
                    Storage::disk('public')->delete($storedPath);
                }
                throw $exception;
            }
            $data['slug'] = Post::uniqueSlug($data['title']) . '-' . Str::lower(Str::random(4));
            try {
                $post = Post::create($data);
            } catch (Throwable $retryException) {
                if ($storedPath) {
                    Storage::disk('public')->delete($storedPath);
                }
                throw $retryException;
            }
        } catch (Throwable $exception) {
            if ($storedPath) {
                Storage::disk('public')->delete($storedPath);
            }
            throw $exception;
        }

        return $post->load([
            'author', 'category',
            'comments' => fn ($q) => $q->with('author')->latest()->limit(50),
        ])->loadCount('comments');
    }

    public function update(StorePostRequest $request, Post $post): Post
    {
        $data = $request->safe()->except(['cover', 'cover_remove']);
        $removeCover = $request->boolean('cover_remove');

        if (array_key_exists('title', $data)) {
            $data['slug'] = Post::uniqueSlug($data['title'], $post->id);
        }
        $this->applyStatus($data, $post);

        $oldPath = $post->cover_path;
        $newPath = null;
        if ($request->hasFile('cover')) {
            $newPath = $request->file('cover')->store('covers', 'public');
            $data['cover_path'] = $newPath;
        } elseif ($removeCover) {
            $data['cover_path'] = null;
        }

        try {
            $post->update($data);
        } catch (Throwable $exception) {
            if ($newPath) {
                Storage::disk('public')->delete($newPath);
            }
            throw $exception;
        }

        if (($newPath || $removeCover) && $oldPath) {
            Storage::disk('public')->delete($oldPath);
        }

        return $post->refresh()->load([
            'author', 'category',
            'comments' => fn ($q) => $q->with('author')->latest()->limit(50),
        ])->loadCount('comments');
    }

    public function delete(Post $post): void
    {
        $coverPath = $post->cover_path;
        $post->delete();

        if ($coverPath) {
            Storage::disk('public')->delete($coverPath);
        }
    }

    private function isSlugCollision(QueryException $exception): bool
    {
        $code = (string) $exception->getCode();

        return in_array($code, ['23000', '23505', '19'], true)
            && str_contains(strtolower($exception->getMessage()), 'slug');
    }

    /**
     * Keep published_at in sync with the status transitions.
     */
    private function applyStatus(array &$data, ?Post $existing = null): void
    {
        $status = $data['status'] ?? $existing?->status ?? Post::STATUS_PUBLISHED;

        if ($status === Post::STATUS_PUBLISHED && ! $existing?->published_at) {
            $data['published_at'] = now();
        }
        if ($status === Post::STATUS_DRAFT) {
            $data['published_at'] = null;
        }
    }
}
