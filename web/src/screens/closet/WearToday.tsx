import { useState } from 'react'
import { useLocation } from 'wouter'
import { Button, Notice, type Suggestion } from '../../kit/index.ts'
import { wearToday } from './outfits.ts'

export function WearToday({ outfit }: { outfit: Suggestion }) {
  const [, navigate] = useLocation()
  const [problem, setProblem] = useState('')
  return <>
    <Notice>{problem}</Notice>
    <Button onClick={() => {
      try {
        wearToday(outfit)
      } catch {
        setProblem("Couldn't save today's outfit. Allow storage in your browser and try again.")
        return
      }
      navigate('/today')
    }}>Wear this today</Button>
  </>
}
