import { Button, Notice, Stage, type BodyPhoto, type Item } from '../../kit/index.ts'
import { SketchFigure } from '../../kit/motion/index.ts'

type Props = { photo: BodyPhoto; items: Item[]; replace: () => void }

export function PhotoStatus({ photo, items, replace }: Props) {
  if (photo.status === 'failed') return <div className="start-replace">
    <Notice>{photo.problem || 'We couldn’t get your photo ready.'}</Notice>
    <Button variant="secondary" onClick={replace}>Choose another photo</Button>
  </div>

  const ready = photo.status === 'ready' && photo.baseUrl
  const choices = items.filter(i => i.list === 'closet' && !i.inWash && i.reading === 'ready')
  return <div className="start-status" role="status">
    <div className="start-figure">
      <SketchFigure>
        {ready && <Stage photo={photo} items={items} worn={[]} preload={choices.map(i => i.id)} />}
      </SketchFigure>
    </div>
    {ready ? 'Your photo is ready.' : 'Getting your photo ready…'}
  </div>
}
