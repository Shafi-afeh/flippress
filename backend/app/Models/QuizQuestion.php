<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One generated quiz question for one user.
 *
 * Relations required by the assignment: user_id -> users, media_id -> posts
 * (a post is our "media item"). submitted_media_id + is_correct stay null
 * until the answer endpoint writes them — that single write is the
 * "answer once" rule.
 */
class QuizQuestion extends Model
{
    protected $fillable = [
        'user_id', 'media_id', 'submitted_media_id', 'is_correct',
    ];

    protected function casts(): array
    {
        return ['is_correct' => 'boolean'];
    }

    // Whether the answer endpoint has already graded this question.
    public function isAnswered(): bool
    {
        return $this->submitted_media_id !== null;
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    // The post whose title is the correct answer.
    public function media(): BelongsTo
    {
        return $this->belongsTo(Post::class, 'media_id');
    }

    // The post the user picked (null until answered).
    public function submittedMedia(): BelongsTo
    {
        return $this->belongsTo(Post::class, 'submitted_media_id');
    }
}
