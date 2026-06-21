const { createApp } = Vue;

// --- IndexedDB Configuration & Wrapper ---
const DB_NAME = 'ImpactEcosystemDB';
const DB_VERSION = 2;

function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains('users')) {
                db.createObjectStore('users', { keyPath: 'email' });
            }
            if (!db.objectStoreNames.contains('events')) {
                db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
            }
            if (!db.objectStoreNames.contains('blogs')) {
                db.createObjectStore('blogs', { keyPath: 'id', autoIncrement: true });
            }
        };
        request.onsuccess = (e) => resolve(e.target.result);
        request.onerror = (e) => reject(e.target.error);
    });
}

async function getAllFromStore(storeName) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, 'readonly');
        const store = transaction.objectStore(storeName);
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function saveToStore(storeName, item) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.put(item);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function deleteFromStore(storeName, key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.delete(key);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

createApp({
    data() {
        return {
            isScrolled: false,
            searchQuery: '',
            mapSrc: 'https://maps.google.com/maps?q=Ahmedabad,%20Gujarat&t=&z=13&ie=UTF8&iwloc=&output=embed',

            // Authentication states
            isLoggedIn: false,
            currentUser: null,
            authMode: 'login', // 'login' or 'register'
            showPassword: false,

            // Admin management tabs
            adminTab: 'users',

            // Events states
            eventsList: [],
            eventForm: {
                title: '',
                date: '',
                location: '',
                description: '',
                image: ''
            },

            // Blogs states
            blogsList: [],
            blogForm: {
                title: '',
                subtitle: '',
                image: '',
                video: '',
                instagramLink: ''
            },
            editingBlogId: null,
            playingBlogVideoId: null,

            // Forms
            loginForm: {
                email: '',
                password: ''
            },
            registerForm: {
                name: '',
                email: '',
                password: '',
                role: 'volunteer', // 'volunteer', 'ngo', 'company'
                extraField: ''
            },
            contactForm: {
                name: '',
                mobile: '',
                email: '',
                message: ''
            },

            // Extras
            extraFieldLabelMap: {
                volunteer: 'Interests / Key Skills (e.g. Teaching, Environment, Healthcare)',
                ngo: 'NGO Registration Number',
                company: 'Company Name / Brand Name'
            },
            extraFieldPlaceholderMap: {
                volunteer: 'e.g. Environment, Teaching, Event Management',
                ngo: 'e.g. NGO12345/2026/GUJ',
                company: 'e.g. Google India CSR'
            },

            // Alerts & Notifications
            authError: '',
            toastMessage: '',
            showToast: false,
            toastIcon: 'fa-check-circle',
            
            // Modal Instances
            authModalInstance: null,
            profileModalInstance: null,
            adminDashboardModalInstance: null,

            // Admin user management states
            editingUserEmail: null,
            editingUserData: null,
            usersList: []
        }
    },
    async mounted() {
        window.addEventListener('scroll', this.handleScroll);
        this.handleScroll();

        // Initialize DB users list and seed admin account
        try {
            const users = await getAllFromStore('users');
            if (!users.some(u => u.email === 'admin@7in1.org')) {
                await saveToStore('users', { 
                    name: 'Admin', 
                    email: 'admin@7in1.org', 
                    password: 'adminPassword123', 
                    role: 'admin', 
                    extraField: 'Platform Owner' 
                });
            }
            await this.loadUsers();
            await this.loadEvents();
            await this.loadBlogs();
        } catch (err) {
            console.error("Database initialization failed:", err);
        }

        // Restore active session
        const session = localStorage.getItem('impact_session');
        if (session) {
            const parsedSession = JSON.parse(session);
            const demoEmails = ['volunteer@7in1.org', 'ngo@7in1.org', 'csr@7in1.org'];
            if (demoEmails.includes(parsedSession.email.toLowerCase())) {
                localStorage.removeItem('impact_session');
                this.currentUser = null;
                this.isLoggedIn = false;
            } else {
                this.currentUser = parsedSession;
                this.isLoggedIn = true;
            }
        }

        // Initialize Modals
        const authEl = document.getElementById('authModal');
        if (authEl) this.authModalInstance = new bootstrap.Modal(authEl);
        
        const profileEl = document.getElementById('profileModal');
        if (profileEl) this.profileModalInstance = new bootstrap.Modal(profileEl);

        const adminEl = document.getElementById('adminDashboardModal');
        if (adminEl) this.adminDashboardModalInstance = new bootstrap.Modal(adminEl);
    },
    beforeUnmount() {
        window.removeEventListener('scroll', this.handleScroll);
    },
    methods: {
        handleScroll() {
            this.isScrolled = window.scrollY > 50;
        },
        searchLocation() {
            if (this.searchQuery.trim() !== '') {
                this.mapSrc = `https://maps.google.com/maps?q=${encodeURIComponent(this.searchQuery)}&t=&z=13&ie=UTF8&iwloc=&output=embed`;
            }
        },
        showAuth(mode) {
            this.authMode = mode;
            this.authError = '';
            this.showPassword = false;
            if (this.authModalInstance) {
                this.authModalInstance.show();
            }
        },
        showProfile() {
            if (this.profileModalInstance) {
                this.profileModalInstance.show();
            }
        },
        showAdminDashboard() {
            if (this.isLoggedIn && this.currentUser && this.currentUser.role === 'admin') {
                if (this.adminDashboardModalInstance) {
                    this.adminDashboardModalInstance.show();
                }
            } else {
                this.triggerToast('Admin access required!', 'fa-lock');
            }
        },
        clickAdminLink() {
            if (this.isLoggedIn && this.currentUser && this.currentUser.role === 'admin') {
                this.showAdminDashboard();
            } else {
                this.authMode = 'login';
                this.authError = '';
                this.loginForm.email = 'admin@7in1.org';
                this.loginForm.password = '';
                this.showAuth('login');
                this.triggerToast('Admin login required.', 'fa-lock');
            }
        },
        triggerToast(msg, icon = 'fa-check-circle') {
            this.toastMessage = msg;
            this.toastIcon = icon;
            this.showToast = true;
            setTimeout(() => {
                this.showToast = false;
            }, 3000);
        },
        togglePassword() {
            this.showPassword = !this.showPassword;
        },
        setRole(role) {
            this.registerForm.role = role;
            this.registerForm.extraField = '';
        },
        async submitLogin() {
            this.authError = '';
            const email = this.loginForm.email.trim();
            const password = this.loginForm.password;

            if (!email || !password) {
                this.authError = 'Please fill in all fields.';
                return;
            }

            const users = await getAllFromStore('users');
            const isAdminCreds = (email.toLowerCase() === 'admin' || email.toLowerCase() === 'admin@7in1.org') && 
                                 (password === 'admin' || password === 'adminPassword123');
            
            let foundUser = null;
            if (isAdminCreds) {
                foundUser = users.find(u => u.role === 'admin');
                if (!foundUser) {
                    foundUser = { name: 'Admin', email: 'admin@7in1.org', password: 'adminPassword123', role: 'admin', extraField: 'Platform Owner' };
                    await saveToStore('users', foundUser);
                    await this.loadUsers();
                }
            } else {
                foundUser = users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
            }

            if (foundUser) {
                this.currentUser = foundUser;
                this.isLoggedIn = true;
                localStorage.setItem('impact_session', JSON.stringify(foundUser));
                
                if (this.authModalInstance) {
                    this.authModalInstance.hide();
                }
                
                this.triggerToast(`Welcome back, ${foundUser.name}!`, 'fa-circle-check');
                
                this.loginForm.email = '';
                this.loginForm.password = '';

                if (foundUser.role === 'admin') {
                    setTimeout(() => {
                        this.showAdminDashboard();
                    }, 500);
                }
            } else {
                this.authError = 'Invalid email or password.';
            }
        },
        async submitRegister() {
            this.authError = '';
            const name = this.registerForm.name.trim();
            const email = this.registerForm.email.trim();
            const password = this.registerForm.password;
            const role = this.registerForm.role;
            const extraField = this.registerForm.extraField.trim();

            if (!name || !email || !password || !extraField) {
                this.authError = 'Please fill in all fields.';
                return;
            }

            if (password.length < 6) {
                this.authError = 'Password must be at least 6 characters.';
                return;
            }

            const users = await getAllFromStore('users');
            if (users.some(u => u.email.toLowerCase() === email.toLowerCase())) {
                this.authError = 'This email address is already registered.';
                return;
            }

            const newUser = { name, email, password, role, extraField };
            await saveToStore('users', newUser);
            await this.loadUsers();
            
            this.currentUser = newUser;
            this.isLoggedIn = true;
            localStorage.setItem('impact_session', JSON.stringify(newUser));
            
            if (this.authModalInstance) {
                this.authModalInstance.hide();
            }

            this.triggerToast(`Successfully registered as a ${role}!`, 'fa-user-plus');

            this.registerForm = {
                name: '',
                email: '',
                password: '',
                role: 'volunteer',
                extraField: ''
            };
        },
        logout() {
            localStorage.removeItem('impact_session');
            this.currentUser = null;
            this.isLoggedIn = false;
            
            if (this.profileModalInstance) {
                this.profileModalInstance.hide();
            }
            if (this.adminDashboardModalInstance) {
                this.adminDashboardModalInstance.hide();
            }
            
            this.triggerToast('Logged out successfully.', 'fa-arrow-right-from-bracket');
        },
        async loadUsers() {
            this.usersList = await getAllFromStore('users');
        },
        getAdminStats() {
            const volunteers = this.usersList.filter(u => u.role === 'volunteer').length;
            const ngos = this.usersList.filter(u => u.role === 'ngo').length;
            const companies = this.usersList.filter(u => u.role === 'company').length;
            return {
                volunteers,
                ngos,
                companies,
                total: volunteers + ngos + companies
            };
        },
        getAllRegisteredUsers() {
            return this.usersList.filter(u => u.role !== 'admin');
        },
        editUser(user) {
            this.editingUserEmail = user.email;
            this.editingUserData = { ...user };
        },
        cancelUserEdit() {
            this.editingUserEmail = null;
            this.editingUserData = null;
        },
        async saveUserEdit() {
            if (!this.editingUserData.name || !this.editingUserData.email || !this.editingUserData.extraField) {
                this.triggerToast('Please fill in all fields.', 'fa-circle-xmark');
                return;
            }
            const users = await getAllFromStore('users');
            const index = users.findIndex(u => u.email.toLowerCase() === this.editingUserEmail.toLowerCase());
            if (index !== -1) {
                if (this.editingUserData.email.toLowerCase() !== this.editingUserEmail.toLowerCase()) {
                    const emailExists = users.some((u, idx) => idx !== index && u.email.toLowerCase() === this.editingUserData.email.toLowerCase());
                    if (emailExists) {
                        this.triggerToast('This email is already taken.', 'fa-circle-xmark');
                        return;
                    }
                }
                await saveToStore('users', this.editingUserData);
                
                if (this.currentUser && this.currentUser.email.toLowerCase() === this.editingUserEmail.toLowerCase()) {
                    this.currentUser = this.editingUserData;
                    localStorage.setItem('impact_session', JSON.stringify(this.editingUserData));
                }
                
                this.triggerToast('User details updated successfully!', 'fa-circle-check');
                this.editingUserEmail = null;
                this.editingUserData = null;
                await this.loadUsers();
            }
        },
        async deleteUser(user) {
            if (confirm(`Are you sure you want to delete ${user.name}?`)) {
                await deleteFromStore('users', user.email);
                this.triggerToast('User deleted successfully.', 'fa-trash-can');
                await this.loadUsers();
            }
        },
        downloadRegisteredUsersExcel() {
            const users = this.getAllRegisteredUsers();
            if (users.length === 0) {
                this.triggerToast('No registered users to export.', 'fa-circle-xmark');
                return;
            }
            
            let csvLines = [];
            csvLines.push("No,Name,Email,Role,Additional Details");
            
            users.forEach((u, index) => {
                const name = `"${u.name.replace(/"/g, '""')}"`;
                const email = `"${u.email.replace(/"/g, '""')}"`;
                const role = `"${u.role.replace(/"/g, '""')}"`;
                const extraField = `"${(u.extraField || '').replace(/"/g, '""')}"`;
                csvLines.push(`${index + 1},${name},${email},${role},${extraField}`);
            });
            
            const csvString = csvLines.join("\r\n");
            const blob = new Blob(["\ufeff" + csvString], { type: "text/csv;charset=utf-8;" });
            
            const link = document.createElement("a");
            if (link.download !== undefined) {
                const url = URL.createObjectURL(blob);
                link.setAttribute("href", url);
                link.setAttribute("download", "registered_users_7in1.csv");
                link.style.visibility = 'hidden';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                this.triggerToast('Excel sheet downloaded!', 'fa-file-excel');
            }
        },
        async loadEvents() {
            this.eventsList = await getAllFromStore('events');
        },
        handleImageUpload(event) {
            const file = event.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    this.eventForm.image = e.target.result;
                };
                reader.readAsDataURL(file);
            }
        },
        async submitCreateEvent() {
            if (!this.isLoggedIn || !this.currentUser || this.currentUser.role !== 'admin') {
                this.triggerToast('Admin authorization required.', 'fa-lock');
                return;
            }
            const { title, date, location, description, image } = this.eventForm;
            if (!title.trim() || !date.trim() || !location.trim() || !description.trim()) {
                this.triggerToast('Please fill in all fields.', 'fa-circle-xmark');
                return;
            }
            const newEvent = {
                id: Date.now(),
                title: title.trim(),
                date: date.trim(),
                location: location.trim(),
                description: description.trim(),
                image: image || ''
            };
            await saveToStore('events', newEvent);
            await this.loadEvents();
            
            this.eventForm = { title: '', date: '', location: '', description: '', image: '' };
            const fileInputs = document.querySelectorAll('input[type="file"]');
            fileInputs.forEach(input => input.value = '');
            
            this.triggerToast('New Event created successfully!', 'fa-calendar-plus');
        },
        async deleteEvent(eventId) {
            if (!this.isLoggedIn || !this.currentUser || this.currentUser.role !== 'admin') {
                this.triggerToast('Admin authorization required.', 'fa-lock');
                return;
            }
            if (confirm('Are you sure you want to delete this event?')) {
                await deleteFromStore('events', eventId);
                await this.loadEvents();
                this.triggerToast('Event deleted successfully.', 'fa-trash-can');
            }
        },
        getUserStats() {
            if (!this.currentUser) return {};
            if (this.currentUser.role === 'volunteer') {
                return {
                    stat1: { val: '4', label: 'Campaigns Joined' },
                    stat2: { val: '28h', label: 'Hours Contributed' },
                    stat3: { val: '450', label: 'Impact Points' },
                    listTitle: 'My Registered Campaigns',
                    listItems: [
                        { title: 'Sabarmati River Cleanup Drive', desc: 'Weekly Saturdays, 7:00 AM - 11:00 AM', status: 'Approved' },
                        { title: 'Diyapainting Volunteer Workshop', desc: 'Upcoming: 20th June 2026', status: 'Pending Approval' },
                        { title: 'Green Ahmedabad Plantation Drive', desc: 'Completed (8 hours credited)', status: 'Completed' }
                    ]
                };
            } else if (this.currentUser.role === 'ngo') {
                return {
                    stat1: { val: '3', label: 'Active Projects' },
                    stat2: { val: '18', label: 'Volunteers Engaged' },
                    stat3: { val: '₹35,200', label: 'Donations Raised' },
                    listTitle: 'Our Marketplace Products & Campaigns',
                    listItems: [
                        { title: 'Handcrafted Diyas', desc: 'Current Inventory: 120 units', status: 'Live' },
                        { title: 'Eco-Friendly Tote Bags', desc: 'Current Inventory: 45 units', status: 'Live' },
                        { title: 'Sabarmati Cleanliness Drive Event', desc: 'Scheduled: 22nd June 2026', status: 'Upcoming' }
                    ]
                };
            } else {
                return {
                    stat1: { val: '₹4.5L', label: 'CSR Funds Utilized' },
                    stat2: { val: '2', label: 'NGOs Sponsored' },
                    stat3: { val: '1,250+', label: 'Lives Impacted' },
                    listTitle: 'Our Sponsored CSR Projects',
                    listItems: [
                        { title: 'Visually Impaired Artisan Training Program', desc: 'Partner: Hope Foundation | Budget: ₹2,00,000', status: 'In Progress' },
                        { title: 'Primary School Education Kit Sponsorship', desc: 'Partner: Vidya Trust | Budget: ₹2,50,000', status: 'Approved & Funded' }
                    ]
                };
            }
        },
        submitContactForm() {
            const { name, mobile, email, message } = this.contactForm;
            if (!name || !mobile || !email || !message) {
                this.triggerToast('Please fill in all fields.', 'fa-circle-xmark');
                return;
            }
            const whatsappNumber = '910000000000';
            const formattedText = `Name: ${name}\nMobile: ${mobile}\nEmail: ${email}\nMessage: ${message}`;
            const encodedText = encodeURIComponent(formattedText);
            const whatsappUrl = `https://api.whatsapp.com/send?phone=${whatsappNumber}&text=${encodedText}`;
            window.open(whatsappUrl, '_blank');

            this.contactForm = {
                name: '',
                mobile: '',
                email: '',
                message: ''
            };
            this.triggerToast('Redirecting to WhatsApp...', 'fa-circle-check');
        },
        async loadBlogs() {
            this.blogsList = await getAllFromStore('blogs');
        },
        handleBlogImageUpload(event) {
            const file = event.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    this.blogForm.image = e.target.result;
                };
                reader.readAsDataURL(file);
            }
        },
        handleBlogVideoUpload(event) {
            const file = event.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    this.blogForm.video = e.target.result;
                };
                reader.readAsDataURL(file);
            }
        },
        async submitCreateBlog() {
            if (!this.isLoggedIn || !this.currentUser || this.currentUser.role !== 'admin') {
                this.triggerToast('Admin authorization required.', 'fa-lock');
                return;
            }
            const { title, subtitle, image, video, instagramLink } = this.blogForm;
            if (!title.trim() || !subtitle.trim() || !instagramLink.trim()) {
                this.triggerToast('Please fill in Title, Subtitle, and Instagram link.', 'fa-circle-xmark');
                return;
            }

            try {
                let newBlogData;
                if (this.editingBlogId) {
                    newBlogData = {
                        id: this.editingBlogId,
                        title: title.trim(),
                        subtitle: subtitle.trim(),
                        image: image || '',
                        video: video || '',
                        instagramLink: instagramLink.trim()
                    };
                } else {
                    newBlogData = {
                        title: title.trim(),
                        subtitle: subtitle.trim(),
                        image: image || '',
                        video: video || '',
                        instagramLink: instagramLink.trim()
                    };
                }

                await saveToStore('blogs', newBlogData);
                await this.loadBlogs();
                this.triggerToast(this.editingBlogId ? 'Blog updated successfully!' : 'Blog published successfully!', 'fa-circle-check');
                this.editingBlogId = null;
            } catch (error) {
                console.error("Failed to save blog:", error);
                this.triggerToast('Database storage error!', 'fa-circle-xmark');
                return;
            }

            this.blogForm = { title: '', subtitle: '', image: '', video: '', instagramLink: '' };
            const fileInputs = document.querySelectorAll('input[type="file"]');
            fileInputs.forEach(input => input.value = '');
        },
        editBlog(blog) {
            this.editingBlogId = blog.id;
            this.blogForm = {
                title: blog.title,
                subtitle: blog.subtitle,
                image: blog.image,
                video: blog.video,
                instagramLink: blog.instagramLink
            };
        },
        cancelBlogEdit() {
            this.editingBlogId = null;
            this.blogForm = { title: '', subtitle: '', image: '', video: '', instagramLink: '' };
            const fileInputs = document.querySelectorAll('input[type="file"]');
            fileInputs.forEach(input => input.value = '');
        },
        async deleteBlog(blogId) {
            if (!this.isLoggedIn || !this.currentUser || this.currentUser.role !== 'admin') {
                this.triggerToast('Admin authorization required.', 'fa-lock');
                return;
            }
            if (confirm('Are you sure you want to delete this blog permanently?')) {
                await deleteFromStore('blogs', blogId);
                await this.loadBlogs();
                this.triggerToast('Blog deleted permanently.', 'fa-trash-can');
                
                if (this.editingBlogId === blogId) {
                    this.cancelBlogEdit();
                }
            }
        }
    }
}).mount('#app');
