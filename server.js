// server.js (v2.1 - Custom Feature: Mail Rewards)
import express from 'express';
import sqlite3 from 'sqlite3';
import multer from 'multer';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit'; // v7+ uses named export
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

// ディレクトリ作成の自動化
const uploadDir = 'public/uploads';
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// ミドルウェア
app.use(cors());
app.use(express.json());
app.use(express.static('public'));
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

// レート制限（スパム防止）
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100 });
app.use(limiter);

// Multer設定（画像・PDFアップロード）
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'public/uploads'),
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage });

// SQLite初期化
const db = new sqlite3.Database('./db.sqlite');
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS puzzles (
      id INTEGER PRIMARY KEY,
      title TEXT,
      description TEXT,
      image_path TEXT,
      reward_title TEXT,
      reward_file TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
});

// Nodemailer設定
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  auth: {
    user: "your-email@gmail.com", // ここを書き換えてください
    pass: "app-password"        // ここを書き換えてください
  }
});

// ======================
// ルーティング
// ======================

// トップページ（パズル一覧）
app.get('/api/puzzles', (req, res) => {
  db.all("SELECT id, title, description, image_path FROM puzzles", [], (err, rows) => {
    if (err) return res.status(500).json({error: err.message});
    res.json(rows);
  });
});

// 特定のパズル情報取得（プレイ画面用）
app.get('/api/puzzle/:id', (req, res) => {
  db.get("SELECT * FROM puzzles WHERE id = ?", [req.params.id], (err, row) => {
    if (err) return res.status(500).json({error: err.message});
    if (!row) return res.status(404).json({error: "Not found"});
    res.json(row);
  });
});

// 管理画面：パズル新規作成
app.post('/api/admin/puzzle', upload.fields([{name:'image'}, {name:'reward'}]), (req, res) => {
  const { title, description, reward_title } = req.body;
  
  if (!req.files || !req.files.image) {
      return res.status(400).json({error: "Image is required"});
  }

  const image_path = `/uploads/${req.files.image[0].filename}`;
  const reward_file = req.files.reward ? `/uploads/${req.files.reward[0].filename}` : null;

  db.run(`INSERT INTO puzzles (title, description, image_path, reward_title, reward_file)
          VALUES (?, ?, ?, ?, ?)`,
    [title, description, image_path, reward_title, reward_file],
    function(err) {
      if (err) return res.status(500).json({error: err.message});
      res.json({ success: true, id: this.lastID });
    }
  );
});

// パズル完成 → メール送信
app.post('/api/complete', upload.none(), async (req, res) => {
  const { puzzle_id, email } = req.body;

  db.get("SELECT * FROM puzzles WHERE id = ?", [puzzle_id], async (err, puzzle) => {
    if (err) return res.status(500).json({error: err.message});
    if (!puzzle || !puzzle.reward_file) return res.status(400).json({error: "Reward not set for this puzzle"});

    const mailOptions = {
      from: '"Modern Art Gallery" <your-email@gmail.com>',
      to: email,
      subject: `${puzzle.reward_title} - 特典資料をお送りします`,
      text: `おめでとうございます！\n\n${puzzle.title} を完成させましたので、特典資料をお送りします。\n\nModern Art Gallery`,
      attachments: [
        {
          filename: path.basename(puzzle.reward_file),
          path: path.join(__dirname, 'public', puzzle.reward_file)
        }
      ]
    };

    try {
      await transporter.sendMail(mailOptions);
      res.json({ success: true, message: "特典をメールでお送りしました！" });
    } catch (e) {
      console.error(e);
      res.status(500).json({error: "メール送信に失敗しました。設定を確認してください。"});
    }
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
  console.log(`管理画面: http://localhost:${PORT}/admin.html`);
});
