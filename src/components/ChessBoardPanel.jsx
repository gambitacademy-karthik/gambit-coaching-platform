import { useCallback, useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import Icon from './Icons.jsx'

const FILE_LABELS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const RANK_LABELS = ['8', '7', '6', '5', '4', '3', '2', '1']
const GLYPHS = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
}

function describeMove(game) {
  if (game.isCheckmate()) return game.turn() === 'w' ? 'Checkmate — Black wins' : 'Checkmate — White wins'
  if (game.isDraw()) return 'Draw'
  if (game.isStalemate()) return 'Stalemate'
  const side = game.turn() === 'w' ? 'White' : 'Black'
  return `${side} to move${game.inCheck() ? ' · in check' : ''}`
}

export default function ChessBoardPanel({ level, loadRequest, onNotice, onHistoryChange, movesSlot }) {
  const [game] = useState(() => new Chess())
  const loadedNonce = useRef(0)

  const [fen, setFen] = useState(game.fen())
  const [history, setHistory] = useState([])
  const [selected, setSelected] = useState(null)
  const [legalTargets, setLegalTargets] = useState([])
  const [lastMove, setLastMove] = useState(null)
  const [flipped, setFlipped] = useState(false)

  const sync = useCallback(() => {
    const moves = game.history({ verbose: true })
    setFen(game.fen())
    setHistory(moves)
    onHistoryChange?.(moves)
  }, [game, onHistoryChange])

  useEffect(() => {
    if (!loadRequest?.nonce || loadRequest.nonce === loadedNonce.current) return
    loadedNonce.current = loadRequest.nonce
    try {
      game.load(loadRequest.fen)
      setSelected(null)
      setLegalTargets([])
      setLastMove(null)
      sync()
      onNotice?.(`Loaded position: ${loadRequest.label || 'study position'}`)
    } catch {
      onNotice?.('That FEN could not be loaded.', 'error')
    }
  }, [game, loadRequest, onNotice, sync])

  const board = {}
  game.board().forEach((row) => {
    row.forEach((square) => {
      if (square) board[square.square] = square
    })
  })

  const checkSquare = useCallback((square) => {
    const piece = board[square]
    const playerColor = game.turn()
    if (selected) {
      if (legalTargets.includes(square)) {
        const move = game.move({ from: selected, to: square, promotion: 'q' })
        if (move) {
          setLastMove({ from: selected, to: square })
          setSelected(null)
          setLegalTargets([])
          sync()
          return
        }
      }
      if (square === selected) {
        setSelected(null)
        setLegalTargets([])
        return
      }
    }
    if (piece && piece.color === playerColor) {
      const moves = game.moves({ square, verbose: true })
      setSelected(square)
      setLegalTargets(moves.map((move) => move.to))
    } else {
      setSelected(null)
      setLegalTargets([])
    }
  }, [board, game, legalTargets, selected, sync])

  const handleUndo = () => {
    const undone = game.undo()
    if (undone) {
      setSelected(null)
      setLegalTargets([])
      setLastMove(null)
      sync()
    }
  }

  const handleReset = () => {
    game.reset()
    setSelected(null)
    setLegalTargets([])
    setLastMove(null)
    setFlipped(false)
    sync()
    onNotice?.('Board reset to the starting position.')
  }

  const handleFlip = () => setFlipped((value) => !value)

  const handleCopyFen = async () => {
    const currentFen = game.fen()
    try {
      await navigator.clipboard.writeText(currentFen)
      onNotice?.('FEN copied to clipboard.')
    } catch {
      onNotice?.(currentFen, 'info')
    }
  }

  const files = flipped ? [...FILE_LABELS].reverse() : FILE_LABELS
  const ranks = flipped ? [...RANK_LABELS].reverse() : RANK_LABELS

  return (
    <section className="board-panel" aria-label={`Chess board · ${level} session`}>
      <div className="board-panel-head">
        <div>
          <p className="eyebrow">Interactive board</p>
          <h2>{level} session</h2>
        </div>
        <span className={`turn-pill ${game.turn() === 'w' ? 'white' : 'black'}`}>
          <span className="turn-dot" /> {describeMove(game)}
        </span>
      </div>

      <div className="board-wrap">
        <div className={`chessboard ${flipped ? 'flipped' : ''}`} role="grid" aria-label="Chess board">
          {ranks.map((rank, rankIndex) =>
            files.map((file, fileIndex) => {
              const square = `${file}${rank}`
              const piece = board[square]
              const isDark = (rankIndex + fileIndex) % 2 === 1
              const isSelected = selected === square
              const isTarget = legalTargets.includes(square)
              const isLast = lastMove && (lastMove.from === square || lastMove.to === square)
              const showFile = rankIndex === 7
              const showRank = fileIndex === 0
              return (
                <button
                  key={square}
                  type="button"
                  className={[
                    'square',
                    isDark ? 'square-dark' : 'square-light',
                    isSelected ? 'square-selected' : '',
                    isLast ? 'square-last' : '',
                    isTarget ? 'square-target' : '',
                  ].filter(Boolean).join(' ')}
                  onClick={() => checkSquare(square)}
                  aria-label={`${square}${piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}`}
                >
                  {showRank && <span className="coord coord-rank">{rank}</span>}
                  {showFile && <span className="coord coord-file">{file}</span>}
                  {isTarget && !piece && <span className="move-dot" />}
                  {isTarget && piece && <span className="capture-ring" />}
                  {piece && (
                    <span className={`piece piece-${piece.color === 'w' ? 'white' : 'black'}`}>
                      {GLYPHS[piece.color][piece.type]}
                    </span>
                  )}
                </button>
              )
            }),
          )}
        </div>
      </div>

      <div className="board-toolbar">
        <button type="button" className="btn btn-ghost-dark" onClick={handleFlip} title="Flip board">
          <Icon name="flip" size={16} /> Flip
        </button>
        <button type="button" className="btn btn-ghost-dark" onClick={handleUndo} disabled={!history.length} title="Undo last move">
          <Icon name="undo" size={16} /> Undo
        </button>
        <button type="button" className="btn btn-ghost-dark" onClick={handleReset} title="Reset board">
          <Icon name="reset" size={16} /> Reset
        </button>
        <button type="button" className="btn btn-ghost-dark" onClick={handleCopyFen} title="Copy current FEN">
          <Icon name="copy" size={16} /> Copy FEN
        </button>
      </div>

      <div className="board-fen" title={fen}>
        <span>FEN</span>
        <code>{fen}</code>
      </div>

      {movesSlot}
    </section>
  )
}
