# 目標タイム到達度 - Stravaランニングアプリ

Strava APIとRiegel式を使ってランニングデータを分析し、目標タイムへの到達度を表示するNext.jsアプリです。OAuth認証でStravaにログインし、LLM（Gemini）によるアドバイスと練習プラン生成に対応しています。

## 機能

- **Strava OAuthログイン**: 「Stravaでログイン」で認証（Client Secretはサーバー側のみで使用）
- **Riegel式による到達度分析**: 10kmなどの短い距離からフルマラソン等の予測タイムを算出
- **AI分析・練習プラン**: Gemini APIによるアドバイスと週別練習プラン生成

## セットアップ

### 1. Strava APIの設定

1. [Strava API Settings](https://www.strava.com/settings/api) でアプリを登録
2. **Client ID** と **Client Secret** を取得
3. **Authorization Callback Domain** を設定:
   - ローカル: `localhost`
   - Vercel本番: `your-app.vercel.app` またはカスタムドメイン

### 2. 環境変数（ローカル）

`.env.local` を作成:

```
STRAVA_CLIENT_ID=your_client_id
STRAVA_CLIENT_SECRET=your_client_secret
NEXT_PUBLIC_APP_URL=http://localhost:3000
GEMINI_API_KEY=your_gemini_api_key
```

> `NEXT_PUBLIC_APP_URL` はOAuthコールバックURLのベースに使用。ローカルでは `http://localhost:3000`。

## Vercel デプロイ

### デプロイ手順

1. GitHub にプッシュ後、[Vercel](https://vercel.com) でインポート
2. または `vercel` CLI: `npx vercel`

### 本番環境変数の設定

Vercel ダッシュボードで **Project → Settings → Environment Variables** に以下を設定:

| 変数名 | 値 | 備考 |
|--------|-----|------|
| `STRAVA_CLIENT_ID` | あなたのClient ID | 必須 |
| `STRAVA_CLIENT_SECRET` | あなたのClient Secret | 必須・サーバー側のみ |
| `NEXT_PUBLIC_APP_URL` | `https://your-app.vercel.app` | 本番URL（カスタムドメインの場合はそのURL） |
| `GEMINI_API_KEY` | GeminiのAPIキー | AI機能に必要 |

> **重要**: `STRAVA_CLIENT_SECRET` は **サーバーサイドでのみ** 使用され、クライアントに露出しません。

### Strava コールバック設定

Vercel デプロイ後、Strava の **Authorization Callback Domain** に以下を追加:

- `your-app.vercel.app`（プロジェクト名.vercel.app）
- カスタムドメインを使用する場合はそのドメイン

コールバックURLは自動で `https://your-app.vercel.app/api/auth/callback` になります。

### Vercel の自動URL

`NEXT_PUBLIC_APP_URL` を設定しない場合、`VERCEL_URL` が自動設定されるため、`https://${VERCEL_URL}/api/auth/callback` が使用されます。プレビューデプロイ時はプレビューURLになるため、本番では `NEXT_PUBLIC_APP_URL` の明示設定を推奨します。
