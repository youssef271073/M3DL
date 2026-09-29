const fs = require('fs');
const path = require('path');
const supabaseAdmin = require('../auth/supabase-admin');
const logger = require('../utils/logger');

const BUCKET_NAME = 'uploads';

const storage = {
  /**
   * Upload a file buffer and return a URL.
   * @param {Buffer} buffer - File buffer
   * @param {string} mimetype - MIME type
   * @param {string} folder - Subfolder (e.g., 'exercises', 'avatars', 'gyms', 'muscles')
   * @returns {{ url: string, filename: string, size: number }}
   */
  async upload(buffer, mimetype, folder = 'general') {
    const size = buffer.length;
    const ext = mimetype.split('/')[1] || 'png';
    const filename = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    // 1. Try to upload to Supabase Storage if configured
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const { data, error } = await supabaseAdmin.storage
          .from(BUCKET_NAME)
          .upload(filename, buffer, {
            contentType: mimetype,
            upsert: true,
          });

        if (error) {
          throw error;
        }

        const { data: publicUrlData } = supabaseAdmin.storage
          .from(BUCKET_NAME)
          .getPublicUrl(filename);

        if (publicUrlData?.publicUrl) {
          logger.info(`[Storage] Uploaded ${filename} to Supabase successfully.`);
          return { url: publicUrlData.publicUrl, filename, size };
        }
      } catch (err) {
        logger.warn(`[Storage] Supabase upload failed, falling back to local storage: ${err.message}`);
      }
    }

    // 2. Fallback to local file storage
    try {
      const localFolder = path.join(__dirname, '../../uploads', folder);
      if (!fs.existsSync(localFolder)) {
        fs.mkdirSync(localFolder, { recursive: true });
      }

      const localFilename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const localFilePath = path.join(localFolder, localFilename);
      fs.writeFileSync(localFilePath, buffer);

      const relativeUrl = `/uploads/${folder}/${localFilename}`;
      logger.info(`[Storage] Saved file locally: ${relativeUrl}`);
      return { url: relativeUrl, filename: localFilename, size };
    } catch (err) {
      logger.error(`[Storage] Local storage write failed: ${err.message}`);
      // Final fallback to base64 data URI so the request doesn't crash
      const url = `data:${mimetype};base64,${buffer.toString('base64')}`;
      return { url, filename, size };
    }
  },

  /**
   * Delete a file by URL.
   * @param {string} url
   */
  async delete(url) {
    if (!url) return true;

    // 1. If it's a Supabase URL, try to delete it
    if (url.includes(process.env.SUPABASE_URL) && url.includes(BUCKET_NAME)) {
      try {
        // Extract filename from URL (everything after bucket name)
        const parts = url.split(`${BUCKET_NAME}/`);
        if (parts.length > 1) {
          const pathInBucket = parts[1];
          const { error } = await supabaseAdmin.storage
            .from(BUCKET_NAME)
            .remove([pathInBucket]);
          if (error) throw error;
          logger.info(`[Storage] Deleted ${pathInBucket} from Supabase.`);
        }
      } catch (err) {
        logger.warn(`[Storage] Supabase delete failed: ${err.message}`);
      }
      return true;
    }

    // 2. If it's a local static URL
    if (url.startsWith('/uploads/')) {
      try {
        const localPath = path.join(__dirname, '../..', url);
        if (fs.existsSync(localPath)) {
          fs.unlinkSync(localPath);
          logger.info(`[Storage] Deleted local file: ${localPath}`);
        }
      } catch (err) {
        logger.error(`[Storage] Local file delete failed: ${err.message}`);
      }
      return true;
    }

    return true;
  }
};

module.exports = storage;