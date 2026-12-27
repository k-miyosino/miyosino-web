# Node.jsのLTSバージョンを使用
# FROM node:24-alpine
FROM node:24-slim

# Alpineのパッケージマネージャ(apk)を使ってbashをインストールします
# RUN apk update && apk add bash git docker
RUN apt-get update && apt-get install -y git sudo && rm -rf /var/lib/apt/lists/*

# 作業ディレクトリを設定
WORKDIR /app

# root ではなく、イメージに入っている一般ユーザー（node）で動かす
RUN chown node:node /app
USER node

# package.jsonとpackage-lock.jsonをコピー
COPY --chown=node:node package*.json ./

# 依存関係をインストール
RUN npm ci

# ソースコードはイメージに入れない（.env.local などの秘密情報が残らないようにするため）。
# 動かすときに docker-compose.yml の volumes で /app に重ねる

# ポート3000を公開
EXPOSE 3000

# 開発サーバーを起動
CMD ["npm", "run", "dev"]

