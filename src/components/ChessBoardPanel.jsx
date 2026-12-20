import { useCallback, useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import Icon from './Icons.jsx'

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const FILE_LABELS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const RANK_LABELS = ['8', '7', '6', '5', '4', '3', '2', '1']
const GLYPHS = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }

function describeMove(game) {
  if (game.isCheckmate()) return game.turn() === 'w' ? 'Checkmate — Black wins' : 'Checkmate — White wins'
  if (game.isDraw()) return 'Draw'
  if (game.isStalemate()) return 'Stalemate'
  const side = game.turn() === 'w' ? 'White' : 'Black'
  return `${side} to move${game.inCheck() ? ' · in check' : ''}`
}

function positionAt(startFen, moves, ply) {
  const temp = new Chess()
  temp.load(startFen)
  for (let index = 0; index < ply; index += 1) temp.move(moves[index].san)
  return temp
}

export default function ChessBoardPanel({
  level,
  loadRequest,
  onNotice,
  onStateChange,
  onTool,
  interactive = true,
  showTools = true,
  expanded = false,
}) {
  const [game] = useState(() => new Chess())
  const loadedNonce = useRef(0)

  const [startFen, setStartFen] = useState(START_FEN)
  const [fen, setFen] = useState(game.fen())
  const [history, setHistory] = useState([])
  const [viewPly, setViewPly] = useState(0)
  const [selected, setSelected] = useState(null)
  const [legalTargets, setLegalTargets] = useState([])
  const [flipped, setFlipped] = useState(false)
  const [theme, setTheme] = useState('slate')
  const [showFen, setShowFen] = useState(false)
  const [toolsHidden, setToolsHidden] = useState(false)

  const clearSelection = useCallback(() => {
    setSelected(null)
    setLegalTargets([])
  }, [])

  const sync = useCallback(() => {
    const moves = game.history({ verbose: true })
    setFen(game.fen())
    setHistory(moves)
    setViewPly(moves.length)
    return moves
  }, [game])

  useEffect(() => {
    onStateChange?.({ fen, pgn: game.pgn(), startFen, history })
  }, [fen, history, startFen, game, onStateChange])

  useEffect(() => {
    if (!loadRequest?.nonce || loadRequest.nonce === loadedNonce.current) return
    loadedNonce.current = loadRequest.nonce
    try {
      game.load(loadRequest.fen)
      setStartFen(loadRequest.fen)
      setSelected(null)
      setLegalTargets([])
      setHistory([])
      setViewPly(0)
      setFen(game.fen())
      onNotice?.(`Loaded position: ${loadRequest.label || 'study position'}`)
    } catch {
      onNotice?.('That FEN could not be loaded.', 'error')
    }
  }, [game, loadRequest, onNotice])

  const atLive = viewPly === history.length

  let displayGame = game
  if (!atLive) {
    try {
      displayGame = positionAt(startFen, history, viewPly)
    } catch {
      displayGame = game
    }
  }

  const board = {}
  displayGame.board().forEach((row) => {
    row.forEach((square) => {
      if (square) board[square.square] = square
    })
  })

  const lastMove = viewPly > 0 ? history[viewPly - 1] : null

  const checkSquare = (square) => {
    if (!interactive) return
    if (!atLive) {
      onNotice?.('You are reviewing an earlier move — press the last-move button to return to the live position.')
      return
    }
    const piece = board[square]
    const playerColor = game.turn()
    if (selected) {
      if (legalTargets.includes(square)) {
        const move = game.move({ from: selected, to: square, promotion: 'q' })
        if (move) {
          clearSelection()
          sync()
          return
        }
      }
      if (square === selected) {
        clearSelection()
        return
      }
    }
    if (piece && piece.color === playerColor) {
      const moves = game.moves({ square, verbose: true })
      setSelected(square)
      setLegalTargets(moves.map((move) => move.to))
    } else {
      clearSelection()
    }
  }

  const goStart = () => {
    clearSelection()
    setViewPly(0)
  }
  const stepBack = () => {
    clearSelection()
    setViewPly((ply) => Math.max(0, ply - 1))
  }
  const stepForward = () => {
    clearSelection()
    setViewPly((ply) => Math.min(history.length, ply + 1))
  }
  const goEnd = () => {
    clearSelection()
    setViewPly(history.length)
  }

  const handleUndo = () => {
    if (!history.length) return
    game.undo()
    clearSelection()
    sync()
  }

  const handleFlip = () => setFlipped((value) => !value)

  const handleReset = () => {
    game.reset()
    setStartFen(START_FEN)
    setFen(game.fen())
    setHistory([])
    setViewPly(0)
    setFlipped(false)
    clearSelection()
    onNotice?.('Board cleared to the starting position.')
  }

  const handleCopyFen = async () => {
    const currentFen = displayGame.fen()
    try {
      await navigator.clipboard.writeText(currentFen)
      onNotice?.('FEN copied to clipboard.')
    } catch {
      onNotice?.(currentFen, 'info')
    }
  }

  const handleCopyPgn = async () => {
    if (!history.length) {
      onNotice?.('No moves to copy yet.')
      return
    }
    const pgn = game.pgn()
    try {
      await navigator.clipboard.writeText(pgn)
      onNotice?.('PGN copied to clipboard.')
    } catch {
      onNotice?.(pgn, 'info')
    }
  }

  const handleTheme = () => {
    setTheme((value) => (value === 'slate' ? 'wood' : 'slate'))
    onNotice?.(`Board theme: ${theme === 'slate' ? 'Classic wood' : 'Academy slate'}.`)
  }

  const handleHelp = () => {
    onNotice?.('Click a piece then a highlighted square to move. Use the playback controls to review the game; copy FEN or PGN from the tools row.')
  }

  const files = flipped ? [...FILE_LABELS].reverse() : FILE_LABELS
  const ranks = flipped ? [...RANK_LABELS].reverse() : RANK_LABELS

  const toolButtons = [
    { id: 'analyze', icon: 'cpu', label: 'Analyse with engine', action: () => onTool?.('analyze') },
    { id: 'expand', icon: 'expand', label: expanded ? 'Shrink board' : 'Expand board', action: () => onTool?.('expand') },
    { id: 'theme', icon: 'palette', label: 'Change board theme', action: handleTheme },
    { id: 'copyFen', icon: 'copy', label: 'Copy FEN', action: handleCopyFen },
    { id: 'copyPgn', icon: 'notes', label: 'Copy PGN', action: handleCopyPgn },
    { id: 'flip', icon: 'flip', label: 'Flip board', action: handleFlip },
    { id: 'live', icon: 'stop', label: 'Return to live position', action: () => { goEnd(); onTool?.('stop') } },
    { id: 'info', icon: 'info', label: 'Show / hide FEN', action: () => setShowFen((value) => !value) },
    { id: 'drawer', icon: 'search', label: 'Load games / positions', action: () => onTool?.('drawer') },
    { id: 'help', icon: 'help', label: 'How to use the board', action: handleHelp },
    { id: 'reaction', icon: 'smile', label: 'Send a reaction', action: () => onTool?.('reaction') },
    { id: 'video', icon: 'video', label: 'Start video call', action: () => onTool?.('video') },
  ]

  return (
    <section className={`board-panel ${expanded ? 'expanded' : ''}`} aria-label={`Chess board · ${level} session`}>
      <div className="board-panel-head">
        <div>
          <p className="eyebrow">Interactive board</p>
          <h2>{level} session</h2>
        </div>
        <span className={`turn-pill ${displayGame.turn() === 'w' ? 'white' : 'black'}`}>
          <span className="turn-dot" /> {describeMove(displayGame)}
          {!atLive && <em> · reviewing {viewPly}/{history.length}</em>}
        </span>
      </div>

      <div className="board-wrap">
        <div className="board-with-coords">
          <div className="board-ranks" aria-hidden="true">
            {ranks.map((rank) => <span key={rank}>{rank}</span>)}
          </div>
          <div className={`chessboard theme-${theme}`} role="grid" aria-label="Chess board">
            {ranks.map((rank, rankIndex) =>
              files.map((file, fileIndex) => {
                const square = `${file}${rank}`
                const piece = board[square]
                const isDark = (rankIndex + fileIndex) % 2 === 1
                const isSelected = selected === square
                const isTarget = legalTargets.includes(square)
                const isLast = lastMove && (lastMove.from === square || lastMove.to === square)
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
                    {isTarget && !piece && <span className="move-dot" />}
                    {isTarget && piece && <span className="capture-ring" />}
                    {piece && (
                      <span className={`piece piece-${piece.color === 'w' ? 'white' : 'black'}`}>
                        {GLYPHS[piece.type]}
                      </span>
                    )}
                  </button>
                )
              }),
            )}
          </div>
          <div className="board-corner" aria-hidden="true" />
          <div className="board-files" aria-hidden="true">
            {files.map((file) => <span key={file}>{file}</span>)}
          </div>
        </div>
      </div>

      <div className="board-controls">
        <div className="control-pill" role="toolbar" aria-label="Game playback">
          <button type="button" className="tool-btn" onClick={goStart} disabled={viewPly === 0} title="First position" aria-label="First position"><Icon name="skipBack" size={17} /></button>
          <button type="button" className="tool-btn" onClick={stepBack} disabled={viewPly === 0} title="Previous move" aria-label="Previous move"><Icon name="stepBack" size={17} /></button>
          <button type="button" className="tool-btn" onClick={stepForward} disabled={atLive} title="Next move" aria-label="Next move"><Icon name="stepForward" size={17} /></button>
          <button type="button" className="tool-btn" onClick={goEnd} disabled={atLive} title="Last position" aria-label="Last position"><Icon name="skipForward" size={17} /></button>
          <span className="tool-divider" />
          <button type="button" className="tool-btn" onClick={handleUndo} disabled={!history.length || !interactive} title="Undo last move" aria-label="Undo last move"><Icon name="undo" size={17} /></button>
          <button type="button" className="tool-btn" onClick={handleFlip} title="Flip board" aria-label="Flip board"><Icon name="flip" size={17} /></button>
          <button type="button" className="tool-btn" onClick={handleReset} disabled={!interactive} title="Clear board" aria-label="Clear board"><Icon name="reset" size={17} /></button>
        </div>
        {showTools && (
          <button type="button" className="hide-tools-btn" onClick={() => setToolsHidden((value) => !value)}>
            <Icon name={toolsHidden ? 'eye' : 'eyeOff'} size={15} /> {toolsHidden ? 'Show tools' : 'Hide tools'}
          </button>
        )}
      </div>

      {showTools && !toolsHidden && (
        <div className="tools-pill" role="toolbar" aria-label="Board tools">
          {toolButtons.map((tool) => (
            <button key={tool.id} type="button" className={`tool-btn ${tool.id === 'live' && !atLive ? 'attention' : ''}`} onClick={tool.action} title={tool.label} aria-label={tool.label}>
              <Icon name={tool.icon} size={17} />
            </button>
          ))}
        </div>
      )}

      {showFen && (
        <div className="board-fen" title={displayGame.fen()}>
          <span>FEN</span>
          <code>{displayGame.fen()}</code>
        </div>
      )}
    </section>
  )
}
