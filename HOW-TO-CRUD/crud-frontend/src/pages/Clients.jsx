import { useState, useEffect } from 'react';
import axios from 'axios';
import NavBar from '../components/Navbar';
import TableList from '../components/TableList';

const API_URL = import.meta.env.VITE_API_URL;

export default function Clients() {
  const [isOpen, setIsOpen] = useState(false);
  const [modalMode, setModalMode] = useState('add');
  const [searchTerm, setSearchTerm] = useState('');
  const [clientData, setClientData] = useState(null);
  const [tableData, setTableData] = useState([]);

  const fetchClients = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/clients`);
      console.log('Fetched clients:', response.data);
      setTableData(response.data);
    } catch (err) {
      console.error('Error fetching clients:', err.message);
    }
  };

  useEffect(() => {
    fetchClients();
  }, []);

  const handleOpen = (mode, client) => {
    setClientData(client);
    setModalMode(mode);
    setIsOpen(true);
  };

  const handleSubmit = async (newClientData) => {
    try {
      if (modalMode === 'add') {
        const response = await axios.post(`${API_URL}/api/clients`, newClientData);
        setTableData((prevData) => [...prevData, response.data]);
      } else {
        const response = await axios.put(`${API_URL}/api/clients/${clientData.id}`, newClientData);
        setTableData((prevData) =>
          prevData.map((client) =>
            client.id === clientData.id ? response.data : client
          )
        );
      }
      setIsOpen(false);
    } catch (error) {
      console.error('Error submitting client data:', error);
    }
  };

  return (
    <>
      <NavBar onOpen={() => handleOpen('add')} onSearch={setSearchTerm} />
      <TableList
        setTableData={setTableData}
        tableData={tableData}
        handleOpen={handleOpen}
        searchTerm={searchTerm}
      />
     
    </>
  );
}
