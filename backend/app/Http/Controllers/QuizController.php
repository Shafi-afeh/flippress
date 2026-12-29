<?php

namespace App\Http\Controllers;

use App\Models\Post;
use App\Models\QuizQuestion;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Media-title quiz — every route sits behind auth:api, so the user id
 * ALWAYS comes from the verified JWT (never a request parameter).
 *
 * Assignment mapping: "media item" = a published Post, "synopsis" = its
 * excerpt, "catalog" = all published posts.
 */
class QuizController extends Controller
{
    /**
     * GET /api/quiz/question — generate a fresh question.
     *
     * Rule: a new question may be taken even if the previous one is
     * unanswered — so every call simply creates a new row.
     * Rule: the response must NOT reveal the answer — options carry only
     * {id, title}, never a flag, and covers are never sent.
     */
    public function question(): JsonResponse
    {
        $catalog = Post::query()
            ->where('status', Post::STATUS_PUBLISHED)
            ->get(['id', 'title', 'excerpt']);

        // Candidates for the correct answer: synopsis must exist and must
        // not literally contain its own title (case-insensitive).
        $eligible = $catalog->filter(
            fn (Post $post) => filled($post->excerpt)
                && mb_stripos($post->excerpt, $post->title) === false
        );

        if ($catalog->count() < 4 || $eligible->isEmpty()) {
            return response()->json([
                'message' => 'The catalog needs at least 4 published items with synopses.',
            ], 409);
        }

        $correct = $eligible->random();

        // Three DIFFERENT titles from the catalog — never the correct one.
        $distractors = $catalog->where('id', '!=', $correct->id)->shuffle()->take(3);
        $options = $distractors->push($correct)->shuffle()
            ->map(fn (Post $post) => ['id' => $post->id, 'title' => $post->title])
            ->values();

        $question = QuizQuestion::create([
            'user_id' => auth('api')->id(),
            'media_id' => $correct->id,
        ]);

        return response()->json([
            'question_id' => $question->id,
            'synopsis' => $correct->excerpt,
            'options' => $options,
        ], 201);
    }

    /**
     * POST /api/quiz/questions/{question}/answer — submit a media id.
     *
     * Rules enforced here (backend decides, not the frontend):
     *  - question must belong to the authenticated user            -> 403
     *  - question may only be answered once                        -> 409
     *  - submitted id must exist in the catalog                    -> 422
     */
    public function answer(Request $request, QuizQuestion $question): JsonResponse
    {
        if ((int) $question->user_id !== (int) auth('api')->id()) {
            return response()->json(['message' => 'This is not your question.'], 403);
        }

        if ($question->isAnswered()) {
            return response()->json(['message' => 'This question was already answered.'], 409);
        }

        $data = $request->validate([
            'media_id' => ['required', 'integer', Rule::exists('posts', 'id')],
        ]);

        $isCorrect = (int) $data['media_id'] === (int) $question->media_id;
        $question->update([
            'submitted_media_id' => $data['media_id'],
            'is_correct' => $isCorrect,
        ]);

        return response()->json([
            'question_id' => $question->id,
            'correct' => $isCorrect,
            'correct_media_id' => $question->media_id,
            'correct_title' => $question->media->title,
        ]);
    }

    /**
     * GET /api/quiz/score — the caller's own score only (rule: scores are
     * scoped to the authenticated user, nothing global is exposed).
     */
    public function score(): JsonResponse
    {
        $mine = QuizQuestion::where('user_id', auth('api')->id());

        return response()->json([
            'answered' => (clone $mine)->whereNotNull('submitted_media_id')->count(),
            'correct' => (clone $mine)->where('is_correct', true)->count(),
        ]);
    }
}
