<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Post extends Model
{
    public const STATUS_DRAFT = 'draft';
    public const STATUS_PUBLISHED = 'published';

    protected $fillable = [
        'user_id', 'category_id', 'title', 'slug', 'excerpt',
        'body', 'cover_path', 'status', 'published_at',
    ];

    protected function casts(): array
    {
        return [
            'published_at' => 'datetime',
        ];
    }

    /**
     * Public URLs use the slug (api/posts/hello-world), admin routes use the id.
     */
    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function comments(): HasMany
    {
        return $this->hasMany(Comment::class)->latest();
    }

    public function scopePublished(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_PUBLISHED);
    }

    /**
     * LIKE search with '!' as the escape char — identical semantics on MySQL,
     * SQLite and Postgres — so user input can't inject % / _ wildcards.
     */
    public function scopeSearch(Builder $query, string $term, array $columns = ['title', 'excerpt', 'body']): Builder
    {
        $term = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $term);
        $pattern = "%{$term}%";

        return $query->where(function ($q) use ($columns, $pattern) {
            foreach ($columns as $col) {
                $q->orWhereRaw("{$col} LIKE ? ESCAPE '!'", [$pattern]);
            }
        });
    }

    /**
     * Generate a unique slug from a title: "Hello World" -> "hello-world[-2]".
     */
    public static function uniqueSlug(string $title, ?int $ignoreId = null): string
    {
        $base = Str::slug($title) ?: 'post';
        $slug = $base;
        $suffix = 2;

        while (static::where('slug', $slug)
            ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->exists()) {
            $slug = "{$base}-{$suffix}";
            $suffix++;
        }

        return $slug;
    }
}
