"use client";

export const runtime = "edge";

import {
  SidebarCloseIcon,
  SidebarOpenIcon,
  HomeIcon,
  UsersIcon,
  SettingsIcon,
  UserIcon,
  Star,
  Plus,
  Zap,
} from "lucide-react";
import axios from "axios";
import { useUser } from "@clerk/nextjs";
import { useEffect, useState, useCallback } from "react";
import Link from 'next/link';
import Testimonialcard from "../components/Testimonialcard";
import Image from 'next/image';
import { BACKEND_URL, getLogoSrc } from "@/lib/config";

interface Rating {
  star: number;
  percentage: number;
}

interface Organization {
  _id: string;
  admin: string;
  name: string;
  logo: string;
  title: string;
  message: string;
  createdAt: string;
  updatedAt: string;
}

interface Testimonial {
  admin: string;
  name: string;
  email: string;
  photo: string;
  star: number;
  text: string;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
  organizationName: string;
}

export default function Dashboard() {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [TotalOrganization, setTotalOrganization] = useState<number>(0);
  const [Organization, setOrganization] = useState<Organization[]>([]);
  const [TotalTestimonials, setTotalTestimonials] = useState<number>(0);
  const [avgrating, setavgrating] = useState<number>(0);
  const [last5testimonial, setlast5testimonial] = useState<Testimonial[]>([]);
  const [ratingData, setRatingData] = useState<Rating[]>([]);
  const [subscriptionPlan, setSubscriptionPlan] = useState<string>("Free");
  const { user } = useUser();
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  const toggleSidebar = () => {
    setSidebarOpen((prev) => !prev);
  };

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth <= 768) {
        setSidebarOpen(false);
      } else {
        setSidebarOpen(true);
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const fetchData = useCallback(async () => {
    if (!user) return;
    try {
      const [organizationsResponse, testimonialsResponse, avgRatingResponse, ratingDistributionResponse, last5TestimonialsResponse] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/admin-organization`, { params: { admin: user?.fullName } }),
        axios.get(`${BACKEND_URL}/api/admin-Testimonials`, { params: { admin: user?.fullName } }),
        axios.get(`${BACKEND_URL}/api/avgrating`, { params: { admin: user?.fullName } }),
        axios.get(`${BACKEND_URL}/api/rating-distribution`, { params: { admin: user?.fullName } }),
        axios.get(`${BACKEND_URL}/api/last5testimonials`, { params: { admin: user?.fullName } }),
      ]);

      setOrganization(organizationsResponse.data);
      setTotalOrganization(organizationsResponse.data.length);

      setTotalTestimonials(testimonialsResponse.data);

      if (avgRatingResponse.data != null) {
        setavgrating(avgRatingResponse.data.toFixed(2));
      }

      setRatingData(ratingDistributionResponse.data);
      setlast5testimonial(last5TestimonialsResponse.data);
    } catch (err) {
      console.error("Error fetching data:", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const handleAgentMutation = () => {
      fetchData();
    };
    window.addEventListener("ts-agent-mutated", handleAgentMutation);
    return () => {
      window.removeEventListener("ts-agent-mutated", handleAgentMutation);
    };
  }, [fetchData]);

  useEffect(() => {
    const checkSubscription = async () => {
      if (user?.primaryEmailAddress?.emailAddress) {
        try {
          const safeFullname = user.fullName || user.username || user.primaryEmailAddress.emailAddress.split('@')[0] || "User";
          const res = await axios.post(`${BACKEND_URL}/api/check-subscription`, {
            userId: user.id,
            fullname: safeFullname,
            email: user.primaryEmailAddress.emailAddress,
          });
          if (res.data?.plan) {
            setSubscriptionPlan(res.data.plan);
          }
        } catch (error) {
          console.error('Error checking subscription:', error);
        }
      }
    };

    checkSubscription();
  }, [user]);

  return (
    <div className="w-full h-screen bg-zinc-950 flex">
      {/* Sidebar */}
      <div
        className={`${sidebarOpen ? "w-64" : "w-10"
          } h-full bg-zinc-900 pt-16 text-white transition-all duration-300 shadow-lg`}
      >
        <button
          onClick={toggleSidebar}
          className="w-full py-4 px-2 flex text-white rounded-lg transition-all duration-200 justify-end cursor-pointer"
        >
          {sidebarOpen ? (
            <div className="flex justify-between w-full">
              <span>{user?.fullName}</span>
              <SidebarCloseIcon />
            </div>
          ) : (
            <SidebarOpenIcon />
          )}
        </button>

        <hr />
        <nav className="">
          <ul>
            {sidebarOpen ? (
              <>
                <Link href={'/dashboard'}>
                  <li className="flex items-center space-x-4 p-4 hover:bg-zinc-700 cursor-pointer rounded-lg transition-all duration-200">
                    <HomeIcon className="w-5 h-5" />
                    <span>Dashboard</span>
                  </li>
                </Link>
                {Organization.map((orga: Organization) => (
                  <Link key={orga._id} href={`/organization/${orga.name}`}>
                    <li className="flex items-center space-x-4 p-4 hover:bg-zinc-700 cursor-pointer rounded-lg transition-all duration-200">
                      <UsersIcon className="w-5 h-5" />
                      <span>{orga.name}</span>
                    </li>
                  </Link>
                ))}

                <Link href={`/settings`}>
                  <li className="flex items-center space-x-4 p-4 hover:bg-zinc-700 cursor-pointer rounded-lg transition-all duration-200">
                    <SettingsIcon className="w-5 h-5" />
                    <span>Settings</span>
                  </li>
                </Link>
              </>
            ) : (
              <>
                <Link href={'/dashboard'}>
                  <li className="flex items-center justify-center py-4 hover:bg-zinc-700 cursor-pointer rounded-lg">
                    <HomeIcon className="w-6 h-6" />
                  </li>
                </Link>
                <li className="flex items-center justify-center py-4 hover:bg-zinc-700 cursor-pointer rounded-lg">
                  <UserIcon className="w-6 h-6" />
                </li>
                <li className="flex items-center justify-center py-4 hover:bg-zinc-700 cursor-pointer rounded-lg">
                  <SettingsIcon className="w-6 h-6" />
                </li>
              </>
            )}
          </ul>
        </nav>
      </div>

      {loading ? (
        <div className="w-full flex items-center justify-center h-screen bg-zinc-950 text-white">
          <div className="flex flex-col items-center">
            <svg width={50} height={50} viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
              <rect x={0} y={0} width="100%" height="100%" fill="#000000" />
              <g>
                <linearGradient id="linear-gradient">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="100%" stopColor="#787988" />
                </linearGradient>
                <path
                  d="M63.85 0A63.85 63.85 0 1 1 0 63.85 63.85 63.85 0 0 1 63.85 0zm.65 19.5a44 44 0 1 1-44 44 44 44 0 0 1 44-44z"
                  fill="url(#linear-gradient)"
                  fillRule="evenodd"
                />
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  from="0 64 64"
                  to="360 64 64"
                  dur="1080ms"
                  repeatCount="indefinite"
                />
              </g>
            </svg>
            <p className="text-lg font-medium mt-3">Loading Dashboard...</p>
          </div>
        </div>
      ) :
        <div className="flex-1 p-8 bg-zinc-950 text-white pt-20 overflow-y-auto">
          {error && (
            <div className="mt-4 p-4 bg-red-900/60 border border-red-700 rounded-lg text-red-200 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center">
                <svg className="w-5 h-5 mr-2 text-red-400 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                <span>{error}</span>
              </div>
              <div className="flex items-center gap-2">
                <Link href="/#pricing">
                  <button className="px-3 py-1 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-md transition cursor-pointer">
                    Upgrade Now
                  </button>
                </Link>
                <button
                  onClick={() => setError('')}
                  className="text-red-300 hover:text-red-100 p-1"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {/* Subscription Limits & Plan Status Bar */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className={`text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full ${
                subscriptionPlan.toLowerCase() === 'pro'
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                  : subscriptionPlan.toLowerCase() === 'standard'
                    ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                    : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
              }`}>
                {subscriptionPlan} Plan
              </span>
              <span className="text-sm text-zinc-300">
                Organizations: <strong className="text-white">{Organization.length}</strong> / {
                  subscriptionPlan.toLowerCase() === 'free' ? '1' : subscriptionPlan.toLowerCase() === 'standard' ? '3' : '∞'
                }
              </span>
              <span className="text-zinc-600 hidden sm:inline">|</span>
              <span className="text-sm text-zinc-300 hidden sm:inline">
                Testimonials: <strong className="text-white">{TotalTestimonials}</strong> / {
                  subscriptionPlan.toLowerCase() === 'free' ? '50' : 'Unlimited'
                }
              </span>
              <span className="text-zinc-600 hidden md:inline">|</span>
              <span className="text-xs text-zinc-400 hidden md:inline">
                {subscriptionPlan.toLowerCase() === 'free' ? 'Watermark: On' : 'Watermark: Removed'}
              </span>
            </div>
            {subscriptionPlan.toLowerCase() !== 'pro' && (
              <Link href="/#pricing">
                <button className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow transition cursor-pointer">
                  <Zap className="w-3.5 h-3.5" /> Upgrade Plan
                </button>
              </Link>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-zinc-900 flex justify-center p-4 rounded-lg shadow-lg flex-col">
              <h2 className="">Total Testimonials</h2>
              <div className="text-2xl font-bold">{TotalTestimonials}</div>
              <p className="text-xs text-muted-foreground">from {TotalOrganization} Organization</p>
            </div>
            <div className="bg-zinc-900 flex justify-center p-4 rounded-lg shadow-lg flex-col">
              <h2 className="">Avg. Rating</h2>
              <div className="flex items-center text-2xl font-bold">
                {avgrating}
                <div className="ml-2 flex items-center">
                  {Array(Math.ceil(avgrating))
                    .fill(0)
                    .map((_, i) => (
                      <Star
                        key={i}
                        className={`h-4 w-4 ${i < 4 ? "fill-primary text-primary" : i === 4 ? "fill-primary/80 text-primary" : "text-muted"}`}
                      />
                    ))}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">Based on {TotalTestimonials} testimonials</p>
            </div>

            <div className="bg-zinc-900 flex justify-center p-4 rounded-lg shadow-lg flex-col col-span-2">
              <h4 className="mb-4 text-sm font-medium">Rating Distribution</h4>

              <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                {[1, 2, 3].map((star) => {
                  const rating = ratingData.find((r) => r.star === star);
                  const percentage = rating ? rating.percentage : 0;

                  return (
                    <div key={star} className="flex items-center gap-2 text-sm">
                      <div className="w-8 text-right flex gap-0.5">
                        <p>{star}</p>
                        <p>★</p>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2 dark:bg-gray-700">
                        <div
                          className="bg-blue-600 h-2 rounded-full"
                          style={{ width: `${percentage}%` }}
                        ></div>
                      </div>
                      <div className="w-8 text-right">{Math.ceil(percentage)}%</div>
                    </div>
                  );
                })}

                {[4, 5].map((star) => {
                  const rating = ratingData.find((r) => r.star === star);
                  const percentage = rating ? rating.percentage : 0;

                  return (
                    <div key={star} className="flex items-center gap-2 text-sm">
                      <div className="w-8 text-right flex gap-0.5">
                        <p>{star}</p>
                        <p>★</p>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2 dark:bg-gray-700">
                        <div
                          className="bg-blue-600 h-2 rounded-full"
                          style={{ width: `${percentage}%` }}
                        ></div>
                      </div>
                      <div className="w-8 text-right">{Math.ceil(percentage)}%</div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>
          <div className="mt-6 text-white">
            <h2 className="text-xl font-bold">Your Testimonial Spaces</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {Organization.map((org: Organization) => (
                <div key={org._id} className="bg-zinc-900 p-6 rounded-lg shadow-lg flex flex-col">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-semibold">{org.name}</h3>
                      <p className="text-sm text-muted-foreground">{org.title}</p>
                    </div>
                    {getLogoSrc(org.logo) ? (
                      <Image
                        src={getLogoSrc(org.logo)!}
                        alt="Organization Logo"
                        className="w-10 h-10 rounded-full object-cover"
                        width={40}
                        height={40}
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xs font-semibold text-zinc-300">
                        {org.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-sm mt-4">
                    {/* <div>
                  <div className="text-muted-foreground">Testimonials</div>
                  <div className="font-medium">35</div>
                </div> */}
                    <div className="flex gap-3 mt-5">
                      <div className="text-muted-foreground">Created At</div>
                      <div className="">: {new Date(org.createdAt).toLocaleDateString('en-GB')}</div>
                    </div>
                  </div>

                  <div className="flex justify-between mt-4">
                    <Link href={`/organization/${org.name}`}>
                      <button className="px-4 py-2 text-sm border rounded-md border-muted hover:bg-zinc-800 cursor-pointer">
                        Manage
                      </button>
                    </Link>
                    <Link href={`/embed/${org.name}`}>
                      <button className="px-4 py-2 text-sm border rounded-md border-muted hover:bg-zinc-800 cursor-pointer">
                        Embed
                      </button>
                    </Link>
                  </div>
                </div>
              ))}
              <div
                className="bg-zinc-900 p-6 rounded-lg shadow-lg flex flex-col items-center justify-center cursor-pointer hover:bg-zinc-800"
                onClick={async () => {
                  try {
                    const safeFullname = user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress?.split('@')[0] || "User";
                    const response = await axios.post(`${BACKEND_URL}/api/check-subscription`, {
                      userId: user?.id,
                      fullname: safeFullname,
                      email: user?.primaryEmailAddress?.emailAddress
                    });
                    const plan = (response.data?.plan || 'Free').toLowerCase();
                    if (plan === 'free' && Organization.length >= 1) {
                      setError('Free plan allows only 1 organization. Please upgrade to Standard (3 orgs) or Pro (unlimited) to add more.');
                      return;
                    }
                    if (plan === 'standard' && Organization.length >= 3) {
                      setError('Standard plan allows up to 3 organizations. Please upgrade to Pro for unlimited organizations.');
                      return;
                    }
                    window.location.href = '/create-organization';
                  } catch (error) {
                    console.error("Error checking subscription:", error);
                    setError('Unable to check subscription. Please try again.');
                  }
                }}
              >
                <div className="rounded-full bg-zinc-900 p-3 place-self-center">
                  <Plus className="h-6 w-6 text-muted-foreground" />
                </div>
                <h3 className="mt-3 font-medium place-self-center">Create New Organization</h3>
                <p className="mt-1 text-center text-sm text-muted-foreground">
                  Add a new testimonial collection for another product or service
                </p>
              </div>
            </div>
          </div>
          <h2 className="text-xl mt-6 font-bold">Recent Testimonials</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {last5testimonial.map((testimonial: Testimonial, index) => (
              <div key={`testimonial-${index}`}>
                <Testimonialcard key={`testimonial-card-${index}`} index={index} testimonial={testimonial} />
                <p className="-mt-6 flex justify-end mr-2 text-gray-500 text-xs">{testimonial.organizationName}</p>
              </div>
            ))}
          </div>
        </div>}

    </div>
  );
}
