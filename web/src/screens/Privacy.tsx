import { BrushStroke } from '../kit/motion/index.ts'
import './Privacy.css'

export function Privacy() {
  const email = import.meta.env.VITE_CONTACT_EMAIL?.trim()
  return <main className="privacy">
    <header>
      <a href="/"><span aria-hidden="true">←</span> Back to Swish</a>
      <h1>Privacy<BrushStroke mode="still" /></h1>
    </header>
    <div>
      <section>
        <h2>Your photos and outfits</h2>
        <p>We store your photo, photos of your clothes and your outfits on our server.</p>
        <p>OpenAI identifies the clothes in your photos and suggests outfits. It uses your photo to create previews and choose clothes that suit you.</p>
      </section>
      <section>
        <h2>Who can open your closet?</h2>
        <p>A cookie helps Swish recognise this browser. To open your closet on another device, make a private link in Closet.</p>
        <p><strong>Anyone with the link can see and change your closet.</strong> Keep it private.</p>
      </section>
      <section>
        <h2>Deleting your data</h2>
        <p>To ask us to delete your photos and outfits, {email ? 'email us.' : 'contact the person who runs this site.'}</p>
        {email && <a href={'mailto:' + email}>{email}</a>}
      </section>
    </div>
  </main>
}
