import { Redirect, Route, Switch } from 'wouter'
import { AddClothes } from './screens/AddClothes.tsx'
import { AddPhoto } from './screens/AddPhoto.tsx'
import { Buy } from './screens/Buy.tsx'
import { Closet } from './screens/Closet.tsx'
import { ItemOutfits } from './screens/ItemOutfits.tsx'
import { Landing } from './screens/Landing.tsx'
import { Privacy } from './screens/Privacy.tsx'
import { Today } from './screens/Today.tsx'

export function App() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/start/photo" component={AddPhoto} />
      <Route path="/start/clothes" component={AddClothes} />
      <Route path="/today" component={Today} />
      <Route path="/closet" component={Closet} />
      <Route path="/closet/:id">{({ id }) => <ItemOutfits id={id} />}</Route>
      <Route path="/buy" component={Buy} />
      <Route path="/privacy" component={Privacy} />
      <Route><Redirect to="/" /></Route>
    </Switch>
  )
}
