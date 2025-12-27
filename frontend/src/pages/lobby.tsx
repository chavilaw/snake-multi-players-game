import { useState } from 'react'

function Lobby() {
    const [players] = useState([
        { id: '1', name: 'Name', isHost: true },
        { id: '2', name: 'guest2', isHost: false }
    ])
    const [playerName, setPlayerName] = useState('')

    // Check if current user is host
    const currentPlayerIsHost = players.some(p => p.isHost);

    return (
        <div className="bg-gray-900 min-h-screen">
            <style>{`
                .text-grey {
                    color: #b9b9b9;
                }
                .border-grey {
                    border-color: #898888;
                }
                .bg-dark {
                    background-color: #1e1e1e;
                }
            `}</style>
            
            <div className="container flex flex-col items-center justify-center h-screen gap-4">
                <h1 className="font-semibold text-grey text-2xl">SnakeGame Lobby</h1>

                <div className="flex flex-col items-center justify-center gap-2">
                    <p className="text-grey">Enter your name:</p>
                    <input 
                        type="text" 
                        placeholder="...." 
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        className="bg-dark text-center border-0 rounded-md p-2 text-grey placeholder-gray-500 focus:outline-none"
                    />
                    <button className="bg-transparent text-grey border border-grey rounded-md p-2 hover:bg-gray-800 transition">
                        Join Game
                    </button>
                </div>

                <div className="flex flex-col items-center justify-center gap-3">
                    <p className="text-grey">Players in lobby ({players.length}/4):</p>
                    <div className="flex flex-col items-start justify-center gap-2">
                        {players.map((player) => (
                            <p key={player.id} className="text-grey flex flex-row items-center gap-2">
                                {player.isHost ? (
                                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#b9b9b9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"></path>
                                        <path d="M5 21h14"></path>
                                    </svg>
                                ) : (
                                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#b9b9b9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M9 10h.01"></path>
                                        <path d="M15 10h.01"></path>
                                        <path d="M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z"></path>
                                    </svg>
                                )}
                                {player.name} {player.isHost && '(Host)'}
                            </p>
                        ))}
                    </div>
                    <p className="text-grey">Waiting for more players...</p>
                </div>

                <div className="flex flex-row items-center justify-center gap-2">
                    <button className="bg-transparent text-grey border border-grey rounded-md p-2 hover:bg-gray-800 transition">
                        Leave Game
                    </button>
                    {/* Only show Start Game button if user is host and 2-4 players */}
                    {currentPlayerIsHost && players.length >= 2 && players.length <= 4 && (
                        <button className="bg-transparent text-grey border border-grey rounded-md p-2 hover:bg-gray-800 transition">
                            Start Game
                        </button>
                    )}
                </div>
            </div>
        </div>
    )
}

export default Lobby
