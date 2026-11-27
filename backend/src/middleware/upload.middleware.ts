import multer from 'multer';
import cloudinary from '../config/cloudinary';
import path from 'path';
import fs from 'fs';

const isCloudinaryConfigured = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
  !process.env.CLOUDINARY_CLOUD_NAME.includes('placeholder') &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_KEY !== '123456789012345' &&
  !process.env.CLOUDINARY_API_KEY.includes('placeholder') &&
  process.env.CLOUDINARY_API_SECRET &&
  !process.env.CLOUDINARY_API_SECRET.includes('placeholder')
);

const createCloudinaryStorage = (folder: string): multer.StorageEngine => ({
  _handleFile: (_req, file, cb) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: `engravia-labs/${folder}`,
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
        transformation: [{ quality: 'auto', fetch_format: 'auto' }],
      },
      (error, result) => {
        if (error || !result) {
          return cb(error || new Error('Cloudinary upload failed'));
        }
        cb(null, {
          path: result.secure_url,
          filename: result.public_id,
          size: result.bytes,
        } as Partial<Express.Multer.File>);
      }
    );

    file.stream.on('error', (err) => cb(err));
    file.stream.pipe(uploadStream);
  },
  _removeFile: (_req, file, cb) => {
    if (file.filename) {
      cloudinary.uploader.destroy(file.filename).catch(() => {});
    }
    cb(null);
  },
});

const createStorage = (folder: string): multer.StorageEngine => {
  if (isCloudinaryConfigured) {
    return createCloudinaryStorage(folder);
  }

  const uploadDir = path.resolve(__dirname, '../../uploads', folder);
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  return {
    _handleFile: (_req, file, cb) => {
      const chunks: Buffer[] = [];
      file.stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      file.stream.on('end', () => {
        const buffer = Buffer.concat(chunks);
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        const ext = path.extname(file.originalname) || '.jpg';
        const filename = `${folder}-${uniqueSuffix}${ext}`;
        const filePath = path.join(uploadDir, filename);

        fs.writeFile(filePath, buffer, (err) => {
          if (err) console.warn('Disk save warning:', err);
        });

        let fileUrl = `/uploads/${folder}/${filename}`;
        if (buffer.length <= 4 * 1024 * 1024) {
          const mime = file.mimetype || 'image/jpeg';
          fileUrl = `data:${mime};base64,${buffer.toString('base64')}`;
        }

        cb(null, {
          path: fileUrl,
          filename: `uploads/${folder}/${filename}`,
          size: buffer.length,
        } as Partial<Express.Multer.File>);
      });
      file.stream.on('error', (err) => cb(err));
    },
    _removeFile: (_req, _file, cb) => {
      cb(null);
    },
  };
};

const fileFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  if (['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.mimetype)) cb(null, true);
  else cb(new Error('Only JPEG, PNG, and WebP allowed.'));
};

export const uploadProductImages = multer({ storage: createStorage('products'), fileFilter, limits: { fileSize: 5 * 1024 * 1024, files: 10 } });
export const uploadCategoryImage = multer({ storage: createStorage('categories'), fileFilter, limits: { fileSize: 3 * 1024 * 1024, files: 1 } });
export const uploadBannerImage = multer({ storage: createStorage('banners'), fileFilter, limits: { fileSize: 5 * 1024 * 1024, files: 2 } });
export const uploadAvatarImage = multer({ storage: createStorage('avatars'), fileFilter, limits: { fileSize: 2 * 1024 * 1024, files: 1 } });
export const uploadCustomOrderFiles = multer({ storage: createStorage('custom-orders'), fileFilter, limits: { fileSize: 8 * 1024 * 1024, files: 5 } });
export const uploadBlogImage = multer({ storage: createStorage('blog'), fileFilter, limits: { fileSize: 4 * 1024 * 1024, files: 1 } });
