import { Request, Response, NextFunction } from 'express';
import Category from '../models/Category';
import { AppError } from '../middleware/error.middleware';
import { deleteFromCloudinary } from '../config/cloudinary';
import slugify from '../utils/slugify';
import { sendDataUriImage, toPublicImageUrl } from '../utils/imageResponse';

const serializeCategory = (cat: any) => {
  if (!cat) return cat;
  const version = cat.updatedAt ? new Date(cat.updatedAt).getTime() : undefined;
  return {
    ...cat,
    ...(cat.image?.url && {
      image: {
        ...cat.image,
        url: cat.image.url.startsWith('/api/categories/')
          ? (version ? `${cat.image.url}?v=${version}` : cat.image.url)
          : toPublicImageUrl(cat.image.url, `/api/categories/${cat._id}/image`, version),
      },
    }),
  };
};

const categoryListProjection = {
  name: 1,
  slug: 1,
  description: 1,
  parent: 1,
  displayOrder: 1,
  isVisible: 1,
  productCount: 1,
  seo: 1,
  createdAt: 1,
  updatedAt: 1,
  image: {
    $cond: {
      if: { $eq: [{ $substrBytes: [{ $ifNull: ['$image.url', ''] }, 0, 5] }, 'data:'] },
      then: {
        url: { $concat: ['/api/categories/', { $toString: '$_id' }, '/image'] },
        publicId: '$image.publicId',
      },
      else: '$image',
    },
  },
};

export const getCategories = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const categories = await Category.aggregate([
      { $match: { isVisible: true } },
      { $project: categoryListProjection },
    ]);
    await Category.populate(categories, { path: 'parent', select: 'name slug' });
    categories.sort((a: any, b: any) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
    res.set('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
    res.json({ success: true, categories: categories.map(serializeCategory) });
  } catch (e) { next(e); }
};

export const getCategoryImage = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const category = await Category.findById(req.params.id).select('image').lean();
    if (!category?.image?.url) return next(new AppError('Category image not found.', 404));
    return sendDataUriImage(res, category.image.url);
  } catch (e) { next(e); }
};

export const getCategoryBySlug = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const category = await Category.findOne({ slug: req.params.slug, isVisible: true }).lean();
    if (!category) return next(new AppError('Category not found.', 404));
    res.json({ success: true, category: serializeCategory(category) });
  } catch (e) { next(e); }
};

export const getAllCategoriesAdmin = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const categories = await Category.aggregate([
      { $project: categoryListProjection },
    ]);
    await Category.populate(categories, { path: 'parent', select: 'name slug' });
    categories.sort((a: any, b: any) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
    res.json({ success: true, categories: categories.map(serializeCategory) });
  } catch (e) { next(e); }
};

export const createCategory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    let slug = slugify(req.body.name);
    let count = 0;
    while (await Category.findOne({ slug: count ? `${slug}-${count}` : slug })) count++;
    if (count) slug = `${slug}-${count}`;
    const image = req.file ? { url: (req.file as any).path, publicId: (req.file as any).filename } : undefined;
    const category = await Category.create({ ...req.body, slug, image, seo: req.body.seo ? JSON.parse(req.body.seo) : {} });
    res.status(201).json({ success: true, category: serializeCategory(category.toObject()) });
  } catch (e) { next(e); }
};

export const updateCategory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) return next(new AppError('Category not found.', 404));
    const updates: any = { ...req.body };
    if (req.body.name && req.body.name !== category.name) updates.slug = slugify(req.body.name);
    if (req.file) {
      if (category.image?.publicId) await deleteFromCloudinary(category.image.publicId);
      updates.image = { url: (req.file as any).path, publicId: (req.file as any).filename };
    }
    if (req.body.seo && typeof req.body.seo === 'string') updates.seo = JSON.parse(req.body.seo);
    const updated = await Category.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true }).lean();
    res.json({ success: true, category: serializeCategory(updated) });
  } catch (e) { next(e); }
};

export const deleteCategory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) return next(new AppError('Category not found.', 404));
    if (category.productCount > 0) return next(new AppError('Cannot delete category with products.', 400));
    if (category.image?.publicId) await deleteFromCloudinary(category.image.publicId);
    await category.deleteOne();
    res.json({ success: true, message: 'Category deleted.' });
  } catch (e) { next(e); }
};

export const toggleCategoryVisibility = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) return next(new AppError('Category not found.', 404));
    category.isVisible = !category.isVisible;
    await category.save();
    res.json({ success: true, category: serializeCategory(category.toObject()) });
  } catch (e) { next(e); }
};
