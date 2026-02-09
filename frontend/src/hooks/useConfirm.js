import { useContext } from 'react'
import ConfirmDialogContext from '../contexts/ConfirmDialogContext'

export function useConfirm() {
    const { confirm } = useContext(ConfirmDialogContext)
    return confirm
}
