import { useState, useEffect } from 'react';
import axios from 'axios';
import NavBar from '../components/room/roomnavbar';
import ModalForm from '../components/room/modalForm';
import RoomCard from '../components/room/roomCard';

const API_URL = import.meta.env.VITE_API_URL;

// Helper to group rooms by propertyId
function groupRoomsByProperty(rooms) {
  const grouped = {};
  rooms.forEach(room => {
    if (!grouped[room.propertyId]) {
      grouped[room.propertyId] = { propertyId: room.propertyId, rooms: [] };
    }
    grouped[room.propertyId].rooms.push(room);
  });
  return Object.values(grouped);
}

export default function Rooms() {
  const [isOpen, setIsOpen] = useState(false);
  const [modalMode, setModalMode] = useState('add');
  const [searchTerm, setSearchTerm] = useState('');
  const [roomData, setRoomData] = useState(null);
  const [allRooms, setAllRooms] = useState([]);

  const fetchRooms = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/rooms`);
      setAllRooms(response.data);
    } catch (err) {
      console.error('Error fetching rooms:', err.message);
    }
  };

  useEffect(() => {
    fetchRooms();
  }, []);

  const handleOpen = (mode, room) => {
    setRoomData(room);
    setModalMode(mode);
    setIsOpen(true);
  };

  const handleSubmit = async (newRoomData) => {
    try {
      if (modalMode === 'add') {
        const response = await axios.post(`${API_URL}/api/rooms`, newRoomData);
        setAllRooms((prev) => [...prev, response.data]);
      } else {
        const response = await axios.put(`${API_URL}/api/rooms/${roomData._id}`, newRoomData);
        setAllRooms((prev) =>
          prev.map((room) => (room._id === roomData._id ? response.data : room))
        );
      }
    } catch (error) {
      console.error('Error submitting room:', error);
    }
    setIsOpen(false);
  };

  // Filter rooms by room number or property name (case-insensitive)
  const filteredRooms = allRooms.filter(room =>
    (room.number && room.number.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (room.propertyName && room.propertyName.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const groupedRooms = groupRoomsByProperty(filteredRooms);

  return (
    <>
      <NavBar onOpen={() => handleOpen('add')} onSearch={setSearchTerm} />

      <div className="p-5 space-y-10">
        {groupedRooms.map(({ propertyId, rooms }) => {
          const propertyName = rooms[0]?.propertyName || propertyId;
          const location = rooms[0]?.location || 'Unknown Location';

          return (
            <div key={propertyId}>
              <h2 className="text-3xl font-semibold mb-1">{propertyName}</h2>
              <p className="text-gray-400 mb-4">{location}</p>

              <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {rooms.map(room => (
                  <div key={room._id} onClick={() => handleOpen('edit', room)}>
                    <RoomCard room={room} />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <ModalForm
        isOpen={isOpen}
        OnSubmit={handleSubmit}
        onClose={() => setIsOpen(false)}
        mode={modalMode}
        clientData={roomData}
      />
    </>
  );
}
