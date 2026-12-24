import { lazy, Suspense } from 'react'
import { Redirect, Route, Switch } from 'wouter'
import { Shell } from './kit/index.ts'
import { AddClothes } from './screens/AddClothes.tsx'
import { AddPhoto } from './screens/AddPhoto.tsx'
import { Buy } from './screens/Buy.tsx'
import { Closet } from './screens/Closet.tsx'
import { ItemOutfits } from './screens/ItemOutfits.tsx'
import { Landing } from './screens/Landing.tsx'
import { Privacy } from './screens/Privacy.tsx'
import { Today } from './screens/Today.tsx'

const Demo = import.meta.env.DEV ? lazy(() => import('./kit/motion/Demo.tsx')) : null

export function App() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      {Demo && <Route path="/demo"><Suspense><Demo /></Suspense></Route>}
      <Route path="/start/photo"><Shell nav={false}><AddPhoto /></Shell></Route>
      <Route path="/start/clothes"><Shell nav={false}><AddClothes /></Shell></Route>
      <Route path="/privacy"><Shell nav={false}><Privacy /></Shell></Route>
      <Route>
        <Shell>
          <Switch>
            <Route path="/today" component={Today} />
            <Route path="/closet" component={Closet} />
            <Route path="/closet/:id">{({ id }) => <ItemOutfits id={id} />}</Route>
            <Route path="/buy" component={Buy} />
            <Route><Redirect to="/" /></Route>
          </Switch>
        </Shell>
      </Route>
    </Switch>
  )
}
