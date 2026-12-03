/*
 This file is part of SMAP.

 SMAP is free software: you can redistribute it and/or modify
 it under the terms of the GNU General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 SMAP is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU General Public License for more details.

 You should have received a copy of the GNU General Public License
 along with SMAP.  If not, see <http://www.gnu.org/licenses/>.

 */

/*
 * Open the module the user starts in after logging on.  The server works it out from the start module an
 * administrator chose, the modules hidden from the user and their security groups.
 */
"use strict";
(function () {
	function go(page) {
		// Only a page on this site
		if (typeof page !== "string" || page.charAt(0) !== "/" || page.charAt(1) === "/" || page.charAt(1) === "\\") {
			page = "/";
		}
		window.location.replace(page);
	}
	var xhr = new XMLHttpRequest();
	// Not from the browser cache: the server lets responses be cached for an hour, and the start module may have changed
	xhr.open("GET", "/surveyKPI/user?_=" + Date.now(), true);
	xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
	xhr.onload = function () {
		var page = "/";
		if (xhr.status === 200) {
			try {
				page = JSON.parse(xhr.responseText).landing_page || "/";
			} catch (e) {
				page = "/";
			}
		}
		go(page);
	};
	xhr.onerror = function () {
		go("/");
	};
	xhr.send();
})();
