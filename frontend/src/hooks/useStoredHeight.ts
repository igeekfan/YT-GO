import {useState} from 'react'

/** A height the user dragged to, kept between runs. Null means the default. */
export function useStoredHeight(key: string) {
    const [height, setHeight] = useState<number | null>(() => Number(localStorage.getItem(key)) || null)
    const save = (next: number | null) => {
        setHeight(next)
        if (next === null) localStorage.removeItem(key)
        else localStorage.setItem(key, String(next))
    }
    return [height, save] as const
}
