<?php

namespace App\Http\Controllers;

use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Support\Facades\Hash;

/**
 * JWT auth endpoints: register, login, me, logout.
 * Response shape matches what the frontend auth helpers expect.
 */
class AuthController extends Controller
{
    // Register always creates a 'user' role — admin accounts are seeded only.
    public function register(RegisterRequest $request)
    {
        $user = User::create([
            'name' => $request->name,
            'email' => $request->email,
            'password' => Hash::make($request->password),
        ]);
        $user->role = User::ROLE_USER; // 'role' is not mass-assignable — set it directly
        $user->save();

        return response()->json([
            'message' => 'User registered successfully',
            'user' => new UserResource($user),
        ], 201);
    }

    // Login issues the JWT the frontend stores and attaches to requests.
    public function login(LoginRequest $request)
    {
        $credentials = $request->only('email', 'password');
        $token = auth('api')->attempt($credentials);

        if (! $token) {
            return response()->json([
                'message' => 'Invalid email or password',
            ], 401);
        }

        return response()->json([
            'message' => 'Login successfully',
            'user' => new UserResource(auth('api')->user()),
            'token' => $token,
        ]);
    }

    // Returns the authenticated profile — used to verify a stored token.
    public function me()
    {
        return response()->json(['user' => new UserResource(auth('api')->user())], 200);
    }

    // Invalidates the token server-side; the client then removes it locally.
    public function logout()
    {
        auth('api')->logout();

        return response()->json(['message' => 'Successfully logged out']);
    }
}
