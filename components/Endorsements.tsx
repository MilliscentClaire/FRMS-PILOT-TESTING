import React, { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { User, ClipboardList, Key } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { fetchWithAuth } from '../lib/apiClient';

export function Endorsements({ currentUser }: { currentUser: any }) {
  const [studentName, setStudentName] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [endorsements, setEndorsements] = useState([]);

  useEffect(() => {
    fetchEndorsements();
  }, []);

  const fetchEndorsements = async () => {
    try {
      const res = await fetchWithAuth('/api/endorsements');
      if (res.ok) {
        const data = await res.json();
        setEndorsements(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) return;
    setLoading(true);
    try {
      const res = await fetchWithAuth('/api/endorsements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentName })
      });
      if (res.ok) {
        const data = await res.json();
        setGeneratedCode(data.temporaryCode);
        toast.success('Endorsement code generated successfully!');
        fetchEndorsements();
        setStudentName('');
      } else {
        toast.error('Failed to generate code.');
      }
    } catch (err) {
      toast.error('Network error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">Faculty Endorsement Portal</h2>
          <p className="text-gray-600 text-sm">Generate temporary login codes for student representatives.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Key className="w-5 h-5 text-purple-600" />
              Generate Endorsement Code
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleGenerate} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="studentName">Student/Organization Name</Label>
                <Input
                  id="studentName"
                  placeholder="e.g. John Doe - CS Council"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" disabled={loading} className="w-full bg-purple-600 hover:bg-purple-700">
                {loading ? 'Generating...' : 'Generate Temporary Code'}
              </Button>
            </form>

            {generatedCode && (
              <div className="mt-6 p-4 bg-purple-50 border border-purple-200 rounded-lg text-center">
                <p className="text-sm text-gray-600 mb-2">Share this code with the student:</p>
                <p className="text-3xl font-mono font-bold text-purple-700 tracking-wider">
                  {generatedCode}
                </p>
                <p className="text-xs text-red-500 mt-2">Code expires in 24 hours.</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ClipboardList className="w-5 h-5 text-purple-600" />
              Active Endorsements
            </CardTitle>
          </CardHeader>
          <CardContent>
            {endorsements.length === 0 ? (
              <p className="text-sm text-gray-500 italic">No active endorsements.</p>
            ) : (
              <div className="space-y-3">
                {endorsements.map((end: any) => (
                  <div key={end.id} className="p-3 bg-gray-50 rounded border flex justify-between items-center">
                    <div>
                      <p className="font-medium text-sm text-gray-800">{end.name}</p>
                      <p className="text-xs text-gray-500">Expires: {new Date(end.codeExpiresAt).toLocaleString()}</p>
                    </div>
                    <div className="font-mono text-sm font-bold bg-white px-2 py-1 rounded border">
                      {end.temporaryCode}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
