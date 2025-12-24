/**
 * Asset Store
 *
 * Manages texture assets: upload, storage, retrieval.
 * Assets are stored as base64 data URLs for embedding in project files.
 */

import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { ProjectAsset, AssetCategory } from '@/types';

export const useAssetStore = defineStore('assets', () => {
  // ============================================
  // State
  // ============================================

  /** Map of filename to asset data */
  const assets = ref<Map<string, ProjectAsset>>(new Map());

  /** Set of folder names per category */
  const folders = ref<Map<AssetCategory, Set<string>>>(new Map([
    ['actor', new Set()],
    ['background', new Set()],
    ['textbox', new Set()]
  ]));

  // ============================================
  // Getters
  // ============================================

  /** Get all assets as array */
  const getAllAssets = computed(() => (): ProjectAsset[] => {
    return Array.from(assets.value.values());
  });

  /** Get assets by category */
  const getAssetsByCategory = computed(() => (category: AssetCategory): ProjectAsset[] => {
    return Array.from(assets.value.values()).filter(a => a.category === category);
  });

  /** Get actor textures */
  const actorTextures = computed(() => getAssetsByCategory.value('actor'));

  /** Get background images */
  const backgroundImages = computed(() => getAssetsByCategory.value('background'));

  /** Get textbox textures */
  const textboxTextures = computed(() => getAssetsByCategory.value('textbox'));

  // ============================================
  // Actions
  // ============================================

  /** Max file size: 10MB */
  const MAX_FILE_SIZE = 10 * 1024 * 1024;

  /**
   * Add a texture from a File object
   * Non-PNG files are automatically converted to PNG format.
   */
  async function addTexture(
    file: File,
    category: AssetCategory,
    folder?: string
  ): Promise<ProjectAsset | null> {
    if (file.size > MAX_FILE_SIZE) {
      throw new Error(`File too large: ${file.name} (max 10MB)`);
    }

    let dataUrl: string;
    let filename = file.name;

    if (file.type === 'image/png') {
      dataUrl = await fileToDataUrl(file);
    } else {
      // Convert non-PNG to PNG
      try {
        const pngBlob = await convertToPng(file);
        dataUrl = await blobToDataUrl(pngBlob);
        // Update filename extension to .png
        filename = filename.replace(/\.[^/.]+$/, '.png');
      } catch (error) {
        console.error(`Failed to convert ${file.name} to PNG:`, error);
        return null;
      }
    }

    const dimensions = await getImageDimensions(dataUrl);

    const asset: ProjectAsset = {
      filename,
      dataUrl,
      width: dimensions.width,
      height: dimensions.height,
      category,
      folder
    };

    // Ensure folder exists in tracking
    if (folder) {
      createFolder(category, folder);
    }

    assets.value.set(filename, asset);
    return asset;
  }

  /**
   * Get asset by filename
   */
  function getAsset(filename: string): ProjectAsset | undefined {
    return assets.value.get(filename);
  }

  /**
   * Get data URL for a filename
   */
  function getDataUrl(filename: string): string | null {
    const asset = assets.value.get(filename);
    return asset?.dataUrl ?? null;
  }

  /**
   * Remove an asset by filename
   */
  function removeAsset(filename: string): void {
    assets.value.delete(filename);
  }

  // ============================================
  // Folder Actions
  // ============================================

  /** Create a new folder within a category */
  function createFolder(category: AssetCategory, folderName: string): void {
    const categoryFolders = folders.value.get(category);
    if (categoryFolders) {
      categoryFolders.add(folderName);
    }
  }

  /** Remove an empty folder */
  function removeFolder(category: AssetCategory, folderName: string): boolean {
    const hasAssets = Array.from(assets.value.values()).some(
      a => a.category === category && a.folder === folderName
    );
    if (hasAssets) return false;

    folders.value.get(category)?.delete(folderName);
    return true;
  }

  /** Get folders for a category */
  function getFolders(category: AssetCategory): string[] {
    return Array.from(folders.value.get(category) || []).sort();
  }

  /** Get assets in a specific folder (or root if folder is undefined) */
  function getAssetsInFolder(category: AssetCategory, folder?: string): ProjectAsset[] {
    return Array.from(assets.value.values()).filter(
      a => a.category === category && (a.folder || undefined) === folder
    );
  }

  /** Move an asset to a different folder */
  function moveAssetToFolder(filename: string, folder?: string): void {
    const asset = assets.value.get(filename);
    if (asset) {
      asset.folder = folder;
      if (folder) {
        createFolder(asset.category, folder);
      }
    }
  }

  /**
   * Clear all assets and folders
   */
  function clear(): void {
    assets.value.clear();
    folders.value = new Map([
      ['actor', new Set()],
      ['background', new Set()],
      ['textbox', new Set()]
    ]);
  }

  /**
   * Load assets from project file
   */
  function loadAssets(projectAssets: ProjectAsset[]): void {
    assets.value.clear();
    folders.value = new Map([
      ['actor', new Set()],
      ['background', new Set()],
      ['textbox', new Set()]
    ]);

    for (const asset of projectAssets) {
      assets.value.set(asset.filename, asset);
      if (asset.folder) {
        folders.value.get(asset.category)?.add(asset.folder);
      }
    }
  }

  /**
   * Check if an asset exists
   */
  function hasAsset(filename: string): boolean {
    return assets.value.has(filename);
  }

  /**
   * Add an asset directly from a URL (for default assets)
   */
  async function addAssetFromUrl(
    url: string,
    filename: string,
    category: AssetCategory,
    folder?: string
  ): Promise<ProjectAsset | null> {
    try {
      // Fetch the image
      const response = await fetch(url);
      const blob = await response.blob();

      // Convert to data URL
      const dataUrl = await blobToDataUrl(blob);

      // Get dimensions
      const dimensions = await getImageDimensions(dataUrl);

      const asset: ProjectAsset = {
        filename,
        dataUrl,
        width: dimensions.width,
        height: dimensions.height,
        category,
        folder
      };

      // Ensure folder exists in tracking
      if (folder) {
        createFolder(category, folder);
      }

      assets.value.set(filename, asset);
      return asset;
    } catch (error) {
      console.error(`Failed to load asset: ${filename}`, error);
      return null;
    }
  }

  /** Info about an actor folder for registration */
  interface ActorFolderInfo {
    folderName: string;
    textures: { filename: string; textureKey: string }[];
    defaultTextureKey: string | null;
  }

  /**
   * Load default assets bundled with the app
   */
  async function loadDefaultAssets(): Promise<{ actorFolders: ActorFolderInfo[] }> {
    // Import default textures using Vite's static import
    const defaultAssets: { url: string; filename: string; category: AssetCategory; folder?: string }[] = [];

    // Map to group actor textures by folder
    const actorFolderMap = new Map<string, { filename: string; textureKey: string }[]>();

    // Helper to extract folder from path (single-level only)
    function extractFolder(path: string, categoryDir: string): string | undefined {
      // path: /src/assets/textures/actors/dio/dio.png
      // Extract relative path after category dir
      const regex = new RegExp(`/${categoryDir}/(.+)/[^/]+\\.png$`);
      const match = path.match(regex);
      return match ? match[1] : undefined;
    }

    // Load actors from actors subdirectory (including subfolders)
    const actorModules = import.meta.glob<{ default: string }>(
      '@/assets/textures/actors/**/*.png',
      { eager: true }
    );

    for (const [path, module] of Object.entries(actorModules)) {
      const filename = path.split('/').pop() ?? '';
      const folder = extractFolder(path, 'actors');
      const url = module.default;
      defaultAssets.push({ url, filename, category: 'actor', folder });

      // Group by folder for actor registration
      if (folder) {
        const textureKey = filename.replace(/\.[^/.]+$/, '');
        if (!actorFolderMap.has(folder)) {
          actorFolderMap.set(folder, []);
        }
        actorFolderMap.get(folder)!.push({ filename, textureKey });
      }
    }

    // Load backgrounds from backgrounds subdirectory (including subfolders)
    const backgroundModules = import.meta.glob<{ default: string }>(
      '@/assets/textures/backgrounds/**/*.png',
      { eager: true }
    );

    for (const [path, module] of Object.entries(backgroundModules)) {
      const filename = path.split('/').pop() ?? '';
      const folder = extractFolder(path, 'backgrounds');
      const url = module.default;
      defaultAssets.push({ url, filename, category: 'background', folder });
    }

    // Load textboxes (including subfolders)
    const textboxModules = import.meta.glob<{ default: string }>(
      '@/assets/textures/textboxes/**/*.png',
      { eager: true }
    );

    for (const [path, module] of Object.entries(textboxModules)) {
      const filename = path.split('/').pop() ?? '';
      const folder = extractFolder(path, 'textboxes');
      const url = module.default;
      defaultAssets.push({ url, filename, category: 'textbox', folder });
    }

    // Also support legacy flat structure (files directly in textures/)
    const legacyModules = import.meta.glob<{ default: string }>(
      '@/assets/textures/*.png',
      { eager: true }
    );

    for (const [path, module] of Object.entries(legacyModules)) {
      const filename = path.split('/').pop() ?? '';
      const url = module.default;

      // Categorize based on filename prefix
      let category: AssetCategory = 'actor';
      if (filename.startsWith('bg')) {
        category = 'background';
      } else if (filename.startsWith('tb_') || filename.startsWith('textbox')) {
        category = 'textbox';
      }

      // Only add if not already loaded from subdirectory
      if (!defaultAssets.some(a => a.filename === filename)) {
        defaultAssets.push({ url, filename, category });
      }
    }

    // Load all assets in parallel
    await Promise.all(
      defaultAssets.map(({ url, filename, category, folder }) =>
        addAssetFromUrl(url, filename, category, folder)
      )
    );

    // Build actorFolders from the map
    const actorFolders: ActorFolderInfo[] = [];
    for (const [folderName, textures] of actorFolderMap.entries()) {
      if (textures.length === 0) continue;
      // Default texture is the one matching the folder name
      const defaultTextureKey = textures.find(t => t.textureKey === folderName)?.textureKey ?? null;
      actorFolders.push({ folderName, textures, defaultTextureKey });
    }

    return { actorFolders };
  }

  return {
    // State
    assets,
    folders,

    // Getters
    getAllAssets,
    getAssetsByCategory,
    actorTextures,
    backgroundImages,
    textboxTextures,

    // Actions
    addTexture,
    addAssetFromUrl,
    getAsset,
    getDataUrl,
    removeAsset,
    clear,
    loadAssets,
    loadDefaultAssets,
    hasAsset,

    // Folder Actions
    createFolder,
    removeFolder,
    getFolders,
    getAssetsInFolder,
    moveAssetToFolder
  };
});

// ============================================
// Helper Functions
// ============================================

/**
 * Convert any image file to PNG format using canvas
 */
async function convertToPng(file: File): Promise<Blob> {
  const img = new Image();
  const url = URL.createObjectURL(file);
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = url;
  });
  URL.revokeObjectURL(url);

  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('Failed to convert to PNG')),
      'image/png'
    );
  });
}

/**
 * Convert a File to a data URL (base64)
 */
function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Convert a Blob to a data URL (base64)
 */
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Get image dimensions from a data URL
 */
function getImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.width, height: img.height });
    img.onerror = reject;
    img.src = dataUrl;
  });
}
