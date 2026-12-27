<?php

namespace App\Http\Controllers;

use App\Http\Requests\StorePostRequest;
use App\Http\Resources\PostResource;
use App\Models\Comment;
use App\Models\Post;
use App\Services\PostCoverService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Admin CMS panel endpoints — every route is behind auth:api + role:admin.
 * Admins see drafts alongside published posts and manage all content.
 */
class AdminPostController extends Controller
{
    public function __construct(private readonly PostCoverService $covers)
    {
    }

    public function index(Request $request)
    {
        $query = Post::query()
            ->with(['author', 'category'])
            ->withCount('comments');

        // Only real statuses may filter — anything else is ignored instead of
        // silently returning an empty page.
        if ($request->filled('status')
            && in_array($request->string('status')->toString(), [Post::STATUS_DRAFT, Post::STATUS_PUBLISHED], true)) {
            $query->where('status', $request->string('status'));
        }

        if ($request->filled('search')) {
            $query->search($request->string('search')->toString(), ['title']);
        }

        return PostResource::collection($query->latest('id')->paginate(10));
    }

    public function store(StorePostRequest $request): JsonResponse
    {
        $post = $this->covers->create($request, (int) auth('api')->id());

        return (new PostResource($post))->response()->setStatusCode(201);
    }

    // Global dashboard numbers — independent of the list's status filter
    // and pagination, so the stat cards never lie.
    public function stats(): JsonResponse
    {
        return response()->json([
            'data' => [
                'total' => Post::count(),
                'published' => Post::where('status', Post::STATUS_PUBLISHED)->count(),
                'drafts' => Post::where('status', Post::STATUS_DRAFT)->count(),
                'comments' => Comment::count(),
            ],
        ]);
    }

    public function show(Post $post): PostResource
    {
        return new PostResource(
            $post->load([
                'author', 'category',
                'comments' => fn ($q) => $q->with('author')->latest()->limit(50),
            ])->loadCount('comments')
        );
    }

    public function update(StorePostRequest $request, Post $post): PostResource
    {
        return new PostResource($this->covers->update($request, $post));
    }

    public function destroy(Post $post): JsonResponse
    {
        $this->covers->delete($post);

        return response()->json(['message' => 'Post deleted successfully.']);
    }
}
