<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Quiz feature — one row per generated question.
     *
     * "media item" in the assignment = a Post in our catalog, so the
     * media_id / submitted_media_id columns are foreign keys into posts.
     * submitted_media_id + is_correct stay NULL until the user answers,
     * which is also how rule "each question answers only once" is enforced.
     */
    public function up(): void
    {
        Schema::create('quiz_questions', function (Blueprint $table) {
            $table->id();
            // Who the question was generated for — taken from the JWT, never the client.
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            // The correct answer — a post id kept secret until the user answers.
            $table->foreignId('media_id')->constrained('posts')->cascadeOnDelete();
            // What the user picked; null = unanswered (the "answer once" guard).
            $table->foreignId('submitted_media_id')->nullable()->constrained('posts')->nullOnDelete();
            // Grading result, decided server-side — the frontend only displays it.
            $table->boolean('is_correct')->nullable();
            $table->timestamps();
            // Score lookups and "is this question mine" checks hit this index.
            $table->index(['user_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('quiz_questions');
    }
};
