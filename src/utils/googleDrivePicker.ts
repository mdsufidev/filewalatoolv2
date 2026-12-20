'use client';

import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from '../core/firebase';

/**
 * Client-side Google Drive file picker & downloader powered by Firebase Auth's
 * GoogleAuthProvider + Google Drive REST API v3. Zero backend server involvement.
 */

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  iconLink?: string;
  thumbnailLink?: string;
}

let cachedAccessToken: string | null = null;
let cachedTokenExpiry = 0;

export async function requestGoogleDriveAccessToken(): Promise<string> {
  if (cachedAccessToken && Date.now() < cachedTokenExpiry) {
    return cachedAccessToken;
  }

  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/drive.readonly');
  provider.setCustomParameters({
    prompt: 'select_account',
  });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken;

  if (!token) {
    throw new Error(
      'Google Drive access token was not granted. Please allow Google Drive permission in the popup.'
    );
  }

  cachedAccessToken = token;
  cachedTokenExpiry = Date.now() + 50 * 60 * 1000;
  return token;
}

export async function listGoogleDriveFiles(
  accessToken: string,
  allowedMimeTypes: string[],
  searchQuery = ''
): Promise<DriveFileItem[]> {
  const conditions: string[] = ['trashed = false'];

  if (allowedMimeTypes.length > 0) {
    const mimeFilter = allowedMimeTypes
      .map((m) => `mimeType = '${m.replace(/'/g, "\\'")}'`)
      .join(' or ');
    conditions.push(`(${mimeFilter})`);
  }

  const trimmed = searchQuery.trim();
  if (trimmed) {
    const escaped = trimmed.replace(/'/g, "\\'");
    conditions.push(`name contains '${escaped}'`);
  }

  const params = new URLSearchParams({
    q: conditions.join(' and '),
    pageSize: '30',
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,size,modifiedTime,iconLink,thumbnailLink)',
  });

  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (response.status === 401) {
    cachedAccessToken = null;
    cachedTokenExpiry = 0;
    throw new Error('Google Drive session expired. Please click Google Drive again.');
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(
      `Google Drive API error (${response.status})${errText ? `: ${errText}` : ''}`
    );
  }

  const data = (await response.json()) as { files?: DriveFileItem[] };
  return data.files || [];
}

export async function downloadGoogleDriveFile(
  accessToken: string,
  item: DriveFileItem
): Promise<File> {
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(item.id)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error(`Failed to download "${item.name}" from Google Drive.`);
  }

  const blob = await response.blob();
  const mime = item.mimeType || blob.type || 'application/octet-stream';
  return new File([blob], item.name, { type: mime, lastModified: Date.now() });
}
