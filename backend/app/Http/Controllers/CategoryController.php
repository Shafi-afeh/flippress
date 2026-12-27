<?php

namespace App\Http\Controllers;

use App\Http\Resources\CategoryResource;
use App\Models\Category;

class CategoryController extends Controller
{
    public function index()
    {
        // Only count published posts — this is a public endpoint, so a raw
        // count would leak the existence of unpublished drafts.
        return CategoryResource::collection(
            Category::query()
                ->withCount(['posts' => fn ($q) => $q->published()])
                ->orderBy('name')
                ->get()
        );
    }
}
