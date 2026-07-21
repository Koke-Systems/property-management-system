import { useState, useEffect } from 'react';
import axios from 'axios';
import Navbar from '../components/property/Navbar';
import PropertyCard from '../components/property/PropertyCard';

const API_URL = import.meta.env.VITE_API_URL;

export default function Properties() {
  const [properties, setProperties] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [mode, setMode] = useState('add');
  const [currentProperty, setCurrentProperty] = useState(null);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');

  const fetchProperties = async () => {
    try {
      const [propertiesRes, summaryRes] = await Promise.all([
        axios.get(`${API_URL}/api/properties`),
        axios.get(`${API_URL}/api/rooms/availability-summary`),
      ]);

      const propertyMap = new Map();

      propertiesRes.data.forEach((prop) => {
        propertyMap.set(prop._id, {
          ...prop,
          totalRooms: 0,
          availableRooms: 0,
          occupiedRooms: 0,
          roomTypes: [],
        });
      });

      summaryRes.data.forEach((summary) => {
        const property = propertyMap.get(summary.propertyId);
        if (property) {
          property.totalRooms = summary.totalRooms || 0;
          property.availableRooms = summary.availableRooms || 0;
          property.occupiedRooms = summary.occupiedRooms || 0;
          property.roomTypes = summary.roomTypes || [];
        }
      });

      setProperties(Array.from(propertyMap.values()));
    } catch (err) {
      console.error('Failed to load properties:', err);
    }
  };

  useEffect(() => {
    fetchProperties();
  }, []);

  const openModal = (mode = 'add', property = null) => {
    setMode(mode);
    setCurrentProperty(property);
    setName(property?.name || '');
    setLocation(property?.location || '');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setName('');
    setLocation('');
    setCurrentProperty(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const propertyData = { name, location };

    try {
      if (mode === 'edit' && currentProperty) {
        const res = await axios.put(
          `${API_URL}/api/properties/${currentProperty._id}`,
          propertyData
        );
        setProperties((prev) =>
          prev.map((p) => (p._id === currentProperty._id ? res.data : p))
        );
      } else {
        const res = await axios.post(`${API_URL}/api/properties`, propertyData);
        setProperties((prev) => [...prev, res.data]);
      }
      closeModal();
    } catch (err) {
      console.error('Failed to save property:', err);
    }
  };

  const filteredProps = properties.filter((p) =>
    `${p.name} ${p.location}`.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <>
      <Navbar
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        onAddClick={() => openModal('add')}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 px-4">
        {filteredProps.map((property) => (
          <PropertyCard
            key={property._id}
            property={property}
            onEdit={() => openModal('edit', property)}
          />
        ))}
      </div>

      {isModalOpen && (
        <dialog open className="modal">
          <div className="modal-box">
            <h3 className="font-bold text-lg py-4">
              {mode === 'edit' ? 'Edit Property' : 'Add New Property'}
            </h3>
            <form onSubmit={handleSubmit}>
              <label className="input input-bordered my-2 flex items-center gap-2">
                Property Name
                <input
                  type="text"
                  className="grow"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </label>
              <label className="input input-bordered my-2 flex items-center gap-2">
                Location
                <input
                  type="text"
                  className="grow"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  required
                />
              </label>

              <div className="modal-action justify-between">
                <button type="button" className="btn btn-ghost" onClick={closeModal}>
                  ✕ Cancel
                </button>
                <button type="submit" className="btn btn-success">
                  {mode === 'edit' ? 'Save Changes' : 'Add Property'}
                </button>
              </div>
            </form>
          </div>
        </dialog>
      )}
    </>
  );
}
