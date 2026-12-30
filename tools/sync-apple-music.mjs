#!/usr/bin/env node
/**
 * Apple Music 歌单同步辅助入口（纯函数均复用 cloud-sync/apple-music-sync.mjs）。
 *
 * 隐私边界：
 * 1. 不在公开仓库硬编码个人 Apple Music 歌单链接（仅通过环境变量 APPLE_MUSIC_PLAYLIST_URL 提供）。
 * 2. 不再向公开 GitHub Pages 目录输出 music/data.json 或 music/data.js；
 *    生产环境请通过已鉴权的 Cloud Run 接口 POST /api/sync/apple-music 写入 Notion 与 Firestore 私有目录。
 */

export {
  buildMusicNotionProperties,
  classifyMusicTrack,
  diffPlaylistTracks,
  extractPlaylistPageFromHtml,
  extractPlaylistSongsFromHtml,
  fetchAppleMusicPlaylistTracks,
  lookupItunesTracks,
  normalizeAmpApiTrack,
  playlistPageResolver,
  recomputeMusicMeta,
  syncPrivateAppleMusic,
} from "../cloud-sync/apple-music-sync.mjs";
