import { fetchWithAuth } from '../lib/apiClient';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Separator } from './ui/separator';
import { User, Mail, Phone, Building2, Users as UsersIcon, Briefcase, Edit2, Save, X, Shield, Hash } from 'lucide-react';
import { toast } from 'sonner';
import type { User as UserType } from '../App';

interface ProfileProps {
  currentUser: UserType;
}

// Extended user profile data - in a real app, this would come from a database
const mockUserProfiles = {
  '1': { // Student
    name: 'Juan Dela Cruz',
    email: 'student@unc.edu.ph',
    role: 'student',
    department: 'College of Engineering',
    organization: 'Engineering Student Council, Robotics Club',
    contactNumber: '+63 912 345 6789',
  },
  '2': { // Dean of Student Affairs
    name: 'Dr. Maria Santos',
    email: 'dean.studentaffairs@unc.edu.ph',
    role: 'faculty',
    department: 'College Student Council',
    position: 'Dean of Student Affairs',
    contactNumber: '+63 917 654 3210',
  },
  '3': { // Admin - GBMO
    name: 'Admin User - GBMO',
    email: 'admin.gbmo@unc.edu.ph',
    role: 'admin',
    department: 'Grounds and Building Management Office',
    position: 'GBMO Administrator',
    contactNumber: '+63 920 123 4567',
  },
  '4': { // Dean of Computer Studies
    name: 'Dr. Roberto Cruz',
    email: 'dean.cs@unc.edu.ph',
    role: 'faculty',
    department: 'Information Technology Department',
    position: 'Dean of Computer Studies',
    contactNumber: '+63 918 765 4321',
  },
  '5': { // Venue Coordinator - Sports Palace
    name: 'Prof. Ana Reyes',
    email: 'coord.sportspalace@unc.edu.ph',
    role: 'faculty',
    department: 'Sports Palace',
    position: 'Sports Palace Coordinator',
    contactNumber: '+63 919 876 5432',
  },
  '6': { // External Client
    name: 'External Client',
    email: 'external@example.com',
    role: 'external',
    organization: 'External Organization',
    contactNumber: '+63 920 000 0000',
    companyName: 'Sample Company',
  },
};

export function Profile({ currentUser }: ProfileProps) {
  const [isEditing, setIsEditing] = useState(currentUser.department === 'Unassigned');
  
  // Get profile data with fallback for unknown users
  const getInitialProfile = () => {
    const profile = mockUserProfiles[currentUser.id as keyof typeof mockUserProfiles];
    if (profile) return profile;
    
    // Fallback profile based on role
    return {
      name: currentUser.name,
      email: currentUser.email || `${currentUser.role}@unc.edu.ph`,
      role: currentUser.role,
      department: currentUser.department || 'General',
      idNumber: currentUser.idNumber || '',
      contactNumber: '+63 900 000 0000',
    };
  };
  
  const [profileData, setProfileData] = useState(getInitialProfile());
  const [isSaving, setIsSaving] = useState(false);

  // Format User ID based on role
  const getUserId = () => {
    if (profileData.idNumber) return profileData.idNumber;
    if (currentUser.role === 'student') {
      return '24-12345';
    }
    return currentUser.id;
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetchWithAuth('/api/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: currentUser.id,
          name: profileData.name,
          email: profileData.email,
          department: profileData.department !== 'Unassigned' ? profileData.department : 'General',
          idNumber: profileData.idNumber,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to update profile');
      }

      toast.success('Profile updated successfully!', {
        description: 'Your changes have been saved.'
      });
      setIsEditing(false);
      
      // Update local storage if needed (optional)
      // window.location.reload(); 
    } catch (error) {
      console.error(error);
      toast.error('Could not save changes. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    if (currentUser.department === 'Unassigned') {
      toast.warning('You must complete your profile first!');
      return;
    }
    // Reset to original data
    setProfileData(getInitialProfile());
    setIsEditing(false);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2>My Profile</h2>
          <p className="text-gray-600 mt-1">
            Manage your personal information and contact details
          </p>
        </div>
        {!isEditing ? (
          <Button
            onClick={() => setIsEditing(true)}
            className="bg-[#C41E3A] hover:bg-[#8B1538]"
          >
            <Edit2 className="w-4 h-4 mr-2" />
            Edit Profile
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button
              onClick={handleCancel}
              variant="outline"
            >
              <X className="w-4 h-4 mr-2" />
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={isSaving}
              className="bg-green-600 hover:bg-green-700"
            >
              <Save className="w-4 h-4 mr-2" />
              {isSaving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        )}
      </div>

      {/* Profile Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="w-5 h-5 text-[#C41E3A]" />
            Personal Information
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Basic Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label htmlFor="name">Full Name</Label>
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-gray-400" />
                <Input
                  id="name"
                  value={profileData.name}
                  onChange={(e) => setProfileData({ ...profileData, name: e.target.value })}
                  disabled={!isEditing}
                  className={!isEditing ? 'bg-gray-50' : ''}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-gray-400" />
                <Input
                  id="email"
                  type="email"
                  value={profileData.email}
                  onChange={(e) => setProfileData({ ...profileData, email: e.target.value })}
                  disabled={!isEditing}
                  className={!isEditing ? 'bg-gray-50' : ''}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="department">Department</Label>
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-gray-400" />
                <Input
                  id="department"
                  value={profileData.department}
                  onChange={(e) => setProfileData({ ...profileData, department: e.target.value })}
                  disabled={!isEditing || currentUser.role === 'admin'}
                  className={!isEditing || currentUser.role === 'admin' ? 'bg-gray-50' : ''}
                  placeholder="e.g., College of Engineering"
                />
              </div>
              {currentUser.role === 'admin' && (
                <p className="text-xs text-gray-500">Department is fixed for administrators</p>
              )}
            </div>

            {/* ID Number for Students */}
            {currentUser.role === 'student' && (
              <div className="space-y-2">
                <Label htmlFor="idNumber">Student ID Number</Label>
                <div className="flex items-center gap-2">
                  <Hash className="w-4 h-4 text-gray-400" />
                  <Input
                    id="idNumber"
                    value={profileData.idNumber}
                    onChange={(e) => setProfileData({ ...profileData, idNumber: e.target.value })}
                    disabled={!isEditing}
                    className={!isEditing ? 'bg-gray-50' : ''}
                    placeholder="e.g., 24-12345"
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="contact">Contact Number</Label>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-gray-400" />
                <Input
                  id="contact"
                  value={profileData.contactNumber}
                  onChange={(e) => setProfileData({ ...profileData, contactNumber: e.target.value })}
                  disabled={!isEditing}
                  className={!isEditing ? 'bg-gray-50' : ''}
                />
              </div>
            </div>

            {/* Show Approver ID for Faculty/Admin */}
            {currentUser.approverId && (
              <div className="space-y-2">
                <Label htmlFor="approverId">Approver ID</Label>
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-gray-400" />
                  <Input
                    id="approverId"
                    value={currentUser.approverId}
                    disabled
                    className="bg-gray-50 font-mono text-sm"
                  />
                </div>
                <p className="text-xs text-gray-500">
                  This ID determines which approval stages you can review
                </p>
              </div>
            )}
          </div>

          <Separator />

          {/* Role-specific fields */}
          {currentUser.role === 'student' && (
            <div className="space-y-2">
              <Label htmlFor="organization">Organizations / Clubs</Label>
              <div className="flex items-center gap-2">
                <UsersIcon className="w-4 h-4 text-gray-400" />
                <Input
                  id="organization"
                  value={(profileData as any).organization || ''}
                  onChange={(e) => setProfileData({ ...profileData, organization: e.target.value })}
                  disabled={!isEditing}
                  className={!isEditing ? 'bg-gray-50' : ''}
                  placeholder="e.g., Student Council, Engineering Club"
                />
              </div>
              <p className="text-xs text-gray-500">List all organizations you are a member of, separated by commas</p>
            </div>
          )}

          {(currentUser.role === 'faculty' || currentUser.role === 'admin') && (
            <div className="space-y-2">
              <Label htmlFor="position">Position / Title</Label>
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-gray-400" />
                <Input
                  id="position"
                  value={(profileData as any).position || ''}
                  onChange={(e) => setProfileData({ ...profileData, position: e.target.value })}
                  disabled={!isEditing}
                  className={!isEditing ? 'bg-gray-50' : ''}
                  placeholder="e.g., Associate Professor, Facility Manager"
                />
              </div>
            </div>
          )}

          {currentUser.role === 'external' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="companyName">Company / Organization Name</Label>
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-gray-400" />
                  <Input
                    id="companyName"
                    value={(profileData as any).companyName || ''}
                    onChange={(e) => setProfileData({ ...profileData, companyName: e.target.value })}
                    disabled={!isEditing}
                    className={!isEditing ? 'bg-gray-50' : ''}
                    placeholder="e.g., ABC Corporation"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="organization">Organization Type</Label>
                <div className="flex items-center gap-2">
                  <UsersIcon className="w-4 h-4 text-gray-400" />
                  <Input
                    id="organization"
                    value={(profileData as any).organization || ''}
                    onChange={(e) => setProfileData({ ...profileData, organization: e.target.value })}
                    disabled={!isEditing}
                    className={!isEditing ? 'bg-gray-50' : ''}
                    placeholder="e.g., Corporate, Non-profit, Government"
                  />
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Account Information */}
      <Card>
        <CardHeader>
          <CardTitle>Account Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Account Type:</span>
              <span className="capitalize font-medium">{currentUser.role}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">{currentUser.role === 'student' ? 'Student ID:' : 'User ID:'}</span>
              <span className="font-medium">{getUserId()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Account Status:</span>
              <span className="text-green-600 font-medium">Active</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Member Since:</span>
              <span className="font-medium">
                {currentUser.createdAt 
                  ? new Date(currentUser.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
                  : 'January 2024'}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
