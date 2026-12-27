<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreCommentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return ['body' => 'required|string|max:1000'];
    }

    public function messages(): array
    {
        return [
            'body.required' => 'Comment text is required',
            'body.max' => 'Comment must not exceed 1000 characters',
        ];
    }
}
