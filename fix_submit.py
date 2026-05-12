import sys

with open('components/RequestForm.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# Add state
if "const [isConfirmModalOpen, setIsConfirmModalOpen]" not in content:
    content = content.replace(
        '  const [isGuestUser, setIsGuestUser] = useState(currentUser.role === \'guest\');',
        '  const [isGuestUser, setIsGuestUser] = useState(currentUser.role === \'guest\');\n  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);'
    )

# Alter Submit Button
content = content.replace(
    'onClick={handleSubmit}',
    'onClick={() => setIsConfirmModalOpen(true)}'
)

# Add confirm submit logic
handleSubmit_logic = """const confirmSubmit = () => {
    setIsConfirmModalOpen(false);
    handleSubmit();
    // Redirect to start
    setCurrentStep(1);
    
    // Optional: Reset important fields back to defaults
    setEventName('');
    setSelectedDates([]);
    setTimeStart('');
    setTimeEnd('');
    setSelectedEquipment({});
    setSelectedPersonnel({});
  };
"""

content = content.replace(
    '  const handleSubmit = () => {',
    handleSubmit_logic + '\n  const handleSubmit = () => {'
)

# Add the Modal render at the very end before the last closing div
modal_jsx = """
      {/* Submit Confirmation Modal */}
      {isConfirmModalOpen && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.12)] max-w-md w-full p-6 animate-in fade-in zoom-in duration-200">
            <h3 className="text-xl font-bold text-gray-900 mb-2">Confirm Submission</h3>
            <p className="text-sm text-gray-600 mb-6 leading-relaxed">
              Do you really want to submit this facility reservation request? It will be sent to the GBMO and appropriate departments for approval.
            </p>
            <div className="flex justify-end gap-3">
              <Button type="button" variant="outline" onClick={() => setIsConfirmModalOpen(false)}>
                Cancel
              </Button>
              <Button type="button" className="bg-green-600 hover:bg-green-700 text-white" onClick={confirmSubmit}>
                Yes, Submit Request
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
"""

# The last closing tag of RequestForm is likely `    </div>\n  );\n}`
content = content.replace('    </div>\n  );\n}', modal_jsx + '  );\n}')

with open('components/RequestForm.tsx', 'w', encoding='utf-8') as f:
    f.write(content)

