<?php

namespace App\Http\Requests;

use App\Models\Post;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validates create and update payloads for posts, including the cover upload.
 * PATCH/PUT fields are optional so partial updates keep existing values.
 */
class StorePostRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $isPatch = $this->isMethod('PATCH') || $this->isMethod('PUT');

        return [
            'title' => [$isPatch ? 'sometimes' : 'required', 'string', 'max:255'],
            'excerpt' => ['sometimes', 'nullable', 'string', 'max:300'],
            'body' => [$isPatch ? 'sometimes' : 'required', 'string'],
            'category_id' => ['sometimes', 'nullable', 'integer', 'exists:categories,id'],
            'status' => ['sometimes', 'string', Rule::in([Post::STATUS_DRAFT, Post::STATUS_PUBLISHED])],
            'cover_remove' => ['sometimes', 'nullable', 'boolean'],
            'cover' => [
                $isPatch ? 'sometimes' : 'nullable',
                'nullable',
                'file',
                'image',
                'mimes:jpg,jpeg,png,webp',
                'max:5120',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'cover.file' => 'Uploaded cover must be a valid file.',
            'cover.image' => 'Uploaded cover must be an image.',
            'cover.mimes' => 'Cover format must be JPG, JPEG, PNG, or WEBP.',
            'cover.max' => 'Cover image size must not exceed 5 MB.',
            'category_id.exists' => 'Selected category does not exist.',
            'status.in' => 'Status must be either draft or published.',
        ];
    }
}
