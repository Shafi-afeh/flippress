<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Comment;
use App\Models\Post;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Ready-to-test accounts + starter content so the site isn't empty.
     *
     *   admin@flippress.test / admin1234   (role: admin)
     *   user@flippress.test  / password123 (role: user)
     */
    public function run(): void
    {
        // 'role' is not mass-assignable — set it explicitly after create.
        $admin = User::firstOrCreate(
            ['email' => 'admin@flippress.test'],
            [
                'name' => 'FlipPress Admin',
                'password' => Hash::make('admin1234'),
            ]
        );
        $admin->forceFill(['role' => User::ROLE_ADMIN])->save();

        $viewer = User::firstOrCreate(
            ['email' => 'user@flippress.test'],
            [
                'name' => 'FlipPress Reader',
                'password' => Hash::make('password123'),
            ]
        );
        $viewer->forceFill(['role' => User::ROLE_USER])->save();

        $categories = collect([
            'Technology', 'Design', 'Tutorials', 'News',
        ])->mapWithKeys(fn ($name) => [
            $name => Category::firstOrCreate(
                ['slug' => \Illuminate\Support\Str::slug($name)],
                ['name' => $name]
            ),
        ]);

        $posts = [
            [
                'title' => 'Welcome to FlipPress',
                'excerpt' => 'A tiny CMS built on Laravel + JWT — this post was seeded by the installer.',
                'body' => "FlipPress is a miniature WordPress-style CMS.\n\nIt separates a public reading experience from an admin publishing panel. Guests can browse published posts, members can join the conversation through comments, and admins manage everything from the Studio.\n\nLog in with the seeded admin account and try publishing your first post.",
                'category' => 'News',
                'status' => Post::STATUS_PUBLISHED,
            ],
            [
                'title' => 'Designing calm interfaces',
                'excerpt' => 'Whitespace, typographic hierarchy, and restraint — the three pillars of premium-feeling UI.',
                'body' => "Premium interfaces rarely shout. They use generous whitespace, a tight type scale, and one confident accent color.\n\nStart with an 8pt spacing grid, pick two font weights, and let the content breathe. Every extra element you remove makes the remaining ones feel more intentional.\n\nFlipPress follows the same rule: one page, one job.",
                'category' => 'Design',
                'status' => Post::STATUS_PUBLISHED,
            ],
            [
                'title' => 'JWT authentication in five minutes',
                'excerpt' => 'How token-based auth works end-to-end: issuing, storing, attaching, and invalidating.',
                'body' => "A JSON Web Token is a signed credential the client stores after login and attaches to every protected request via the Authorization: Bearer header.\n\nThe server verifies the signature — no session lookup needed. Logging out invalidates the token server-side so it can't be replayed.",
                'category' => 'Tutorials',
                'status' => Post::STATUS_PUBLISHED,
            ],
            [
                'title' => 'Draft: upcoming features',
                'excerpt' => 'This draft is invisible to guests — only the admin panel can see it.',
                'body' => "Work in progress.\n\n- Tagging system\n- Featured post pinning\n- RSS feed\n\nDrafts never appear on the public site until published.",
                'category' => 'Technology',
                'status' => Post::STATUS_DRAFT,
            ],
        ];

        foreach ($posts as $data) {
            Post::firstOrCreate(
                ['slug' => Post::uniqueSlug($data['title'])],
                [
                    'user_id' => $admin->id,
                    'category_id' => $categories[$data['category']]->id,
                    'title' => $data['title'],
                    'excerpt' => $data['excerpt'],
                    'body' => $data['body'],
                    'status' => $data['status'],
                    'published_at' => $data['status'] === Post::STATUS_PUBLISHED ? now() : null,
                ]
            );
        }

        if ($first = Post::published()->first()) {
            Comment::firstOrCreate(
                ['post_id' => $first->id, 'user_id' => $viewer->id, 'body' => 'First comment — the JWT-protected comment flow works.'],
            );
        }
    }
}
