import { useEffect, useState } from "react";
import { getDatabase } from "./db";
import { v4 as uuidv4 } from "uuid";
import "./App.css";

function App() {
  const [heroes, setHeroes] = useState([]);
  const [db, setDb] = useState(null);
  const [name, setName] = useState("");

  useEffect(() => {
    const init = async () => {
      const database = await getDatabase();
      setDb(database);

      // Subscribe to the local Query
      // This updates automatically when Sync happens or local data changes
      database.heroes
        .find({
          selector: {
            is_deleted: { $eq: false }, // CHANGED FROM 'deleted' to 'is_deleted'
          },
          sort: [{ updated_at: "desc" }],
        })
        .$ // Returns an Observable
        .subscribe((docs) => {
          setHeroes(docs);
        });
    };
    init();
  }, []);

  const addHero = async () => {
    if (!name) return;
    const color = "#" + Math.floor(Math.random() * 16777215).toString(16);

    // We insert into RxDB (Local). Sync handles the backend.
    await db.heroes.insert({
      id: uuidv4(),
      name,
      color,
      updated_at: new Date().toISOString(),
      is_deleted: false, // CHANGED FROM 'deleted' to 'is_deleted'
    });
    setName("");
  };

  const removeHero = async (hero) => {
    // Soft Delete: Update flag to true so the deletion syncs to server
    await hero.patch({
      is_deleted: true, // CHANGED FROM 'deleted' to 'is_deleted'
      updated_at: new Date().toISOString(),
    });
  };

  return (
    <div className="container">
      <h1>🦸 Offline-First Heroes</h1>
      <div className="status-badge">
        {navigator.onLine ? "🟢 Online" : "🔴 Offline"}
      </div>

      <div className="card">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Hero Name"
        />
        <button onClick={addHero}>Add Hero</button>
      </div>

      <ul className="hero-list">
        {heroes.map((hero) => (
          <li key={hero.id} style={{ borderLeft: `5px solid ${hero.color}` }}>
            <span>{hero.name}</span>
            <button onClick={() => removeHero(hero)}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default App;
