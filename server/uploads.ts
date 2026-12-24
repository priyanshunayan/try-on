import type { FastifyRequest } from 'fastify'
import sharp from 'sharp'
import { RequestError } from './errors.ts'

const maxBytes = 15 * 1024 * 1024
const invalid = 'Choose a JPEG, PNG, WebP or HEIC photo.'

export async function upload(request: FastifyRequest, item = false) {
  let data: Buffer | undefined
  let heic = false
  let list: 'closet' | 'checking' = 'closet'
  if (!request.isMultipart()) throw new RequestError(invalid)
  try {
    for await (const part of request.parts({ limits: {
      files: 1, fileSize: maxBytes + 1, fields: 1, fieldSize: 32, parts: 3,
    } })) {
      if (part.type === 'file') {
        data = await part.toBuffer()
        if (data.length > maxBytes) throw new RequestError('Choose a photo under 15 MB.', 413, 'too_large')
        if (part.fieldname !== 'photo') throw new RequestError(invalid)
        heic = /image\/hei[cf]/i.test(part.mimetype) || /\.hei[cf]$/i.test(part.filename)
      } else {
        if (!item || part.fieldname !== 'list' || (part.value !== 'closet' && part.value !== 'checking')) {
          throw new RequestError('Choose where to add this item.')
        }
        list = part.value
      }
    }
  } catch (error) {
    if (error instanceof RequestError) throw error
    if ((error as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
      throw new RequestError('Choose a photo under 15 MB.', 413, 'too_large')
    }
    throw new RequestError(invalid)
  }
  if (!data?.length) throw new RequestError(invalid)
  try {
    const image = sharp(data, { limitInputPixels: 50_000_000 })
    const { format, compression } = await image.metadata()
    if (format === 'heif' && compression !== 'av1') heic = true
    else if (!['jpeg', 'png', 'webp'].includes(format)) throw new RequestError(invalid)
    const buffer = await image.autoOrient().resize(2048, 2048, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: 'white' }).jpeg({ quality: 88 }).toBuffer()
    return { buffer, list }
  } catch (error) {
    if (error instanceof RequestError) throw error
    if (heic) throw new RequestError('We can’t open this HEIC photo. Choose a JPEG, PNG or WebP instead.')
    throw new RequestError(invalid)
  }
}
